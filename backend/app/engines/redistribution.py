"""Smart Resource Redistribution engine.

Matches surplus/expiring inventory at donor facilities to predicted shortages
at recipient facilities while enforcing safety-stock, transit-time, shelf-life,
and cold-chain constraints.
"""

from __future__ import annotations

import math

from app.models import (
    Batch,
    ExpiryRisk,
    Facility,
    Medicine,
    StockoutPrediction,
    TransferProposal,
    TransferStatus,
)


def compute_distance_and_transit(src: Facility, dst: Facility) -> tuple[float, float]:
    """Calculate approximate road distance (km) and transit duration (hours)."""
    r_earth = 6371.0
    lat1, lon1 = math.radians(src.latitude), math.radians(src.longitude)
    lat2, lon2 = math.radians(dst.latitude), math.radians(dst.longitude)
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    )
    crow_km = 2 * r_earth * math.asin(min(1.0, math.sqrt(a)))
    road_km = round(max(3.5, crow_km * 1.25), 1)
    # Urban hospital courier average speed ~32 km/h + 1.2h dispatch/handover buffer
    transit_hours = round(1.2 + road_km / 32.0, 1)
    return road_km, transit_hours


def generate_redistribution_plan(
    facilities: list[Facility],
    medicines: list[Medicine],
    batches: list[Batch],
    predictions: list[StockoutPrediction],
    expiry_risks: list[ExpiryRisk],
    existing_proposals: list[TransferProposal] | None = None,
) -> list[TransferProposal]:
    """Produce constraint-validated transfer proposals prioritizing urgent deficits & expiry salvage."""
    fac_map = {f.id: f for f in facilities}
    med_map = {m.id: m for m in medicines}
    pred_map = {(p.facility_id, p.medicine_id): p for p in predictions}
    expiry_map = {e.batch_id: e for e in expiry_risks}

    # Track already-committed approved/dispatched transfers so we don't double-propose
    committed_by_pair: dict[tuple[str, str], int] = {}
    committed_batch_qty: dict[str, int] = {}
    retained_proposals: list[TransferProposal] = []
    for prop in existing_proposals or []:
        if prop.status in (TransferStatus.APPROVED, TransferStatus.DISPATCHED, TransferStatus.REJECTED):
            retained_proposals.append(prop)
        if prop.status in (TransferStatus.APPROVED, TransferStatus.DISPATCHED):
            committed_by_pair[(prop.to_facility_id, prop.medicine_id)] = (
                committed_by_pair.get((prop.to_facility_id, prop.medicine_id), 0)
                + prop.quantity
            )
            committed_batch_qty[prop.batch_id] = (
                committed_batch_qty.get(prop.batch_id, 0) + prop.quantity
            )

    # Track remaining donor facility total stock and batch quantities dynamically
    facility_stock: dict[tuple[str, str], int] = {}
    batch_available: dict[str, int] = {}
    batches_by_fac_med: dict[tuple[str, str], list[Batch]] = {}
    for batch in batches:
        avail = max(0, batch.quantity - committed_batch_qty.get(batch.id, 0))
        batch_available[batch.id] = avail
        key = (batch.facility_id, batch.medicine_id)
        facility_stock[key] = facility_stock.get(key, 0) + avail
        batches_by_fac_med.setdefault(key, []).append(batch)

    # Identify recipient deficits sorted by lowest Days-of-Supply first
    deficits: list[tuple[StockoutPrediction, int]] = []
    for pred in predictions:
        fac = fac_map[pred.facility_id]
        if fac.is_offline:
            continue
        med = med_map[pred.medicine_id]
        incoming = committed_by_pair.get((pred.facility_id, pred.medicine_id), 0)
        effective_stock = pred.current_stock + incoming
        effective_days = effective_stock / max(pred.effective_daily_demand, 0.1)
        if effective_days < 10.0:
            desired_stock = int(round(pred.effective_daily_demand * med.target_coverage_days))
            needed = max(1, desired_stock - effective_stock)
            deficits.append((pred, needed))

    deficits.sort(key=lambda item: (item[0].days_until_stockout, -med_map[item[0].medicine_id].criticality_weight))

    new_proposals: list[TransferProposal] = []
    proposal_counter = 1

    for recipient_pred, needed_qty in deficits:
        rec_fac = fac_map[recipient_pred.facility_id]
        med = med_map[recipient_pred.medicine_id]
        if med.requires_cold_chain and not rec_fac.has_cold_chain:
            continue

        remaining_need = needed_qty
        # Score all eligible donor batches across other online facilities
        candidates: list[tuple[float, Facility, Batch, int, float, float, int]] = []

        for donor_fac in facilities:
            if donor_fac.id == rec_fac.id or donor_fac.is_offline:
                continue
            if med.requires_cold_chain and not donor_fac.has_cold_chain:
                continue

            donor_pred = pred_map.get((donor_fac.id, med.id))
            if donor_pred is None:
                continue

            donor_curr = facility_stock.get((donor_fac.id, med.id), 0)
            # Donor must keep at least safety stock + 3 days buffer
            donor_floor = math.ceil(donor_pred.safety_stock + donor_pred.effective_daily_demand * 3.0)
            donor_surplus = donor_curr - donor_floor
            if donor_surplus <= 0:
                continue

            distance_km, transit_hours = compute_distance_and_transit(donor_fac, rec_fac)
            transit_days = transit_hours / 24.0
            # Hard Constraint: must arrive before recipient stocks out
            if transit_days >= max(0.5, recipient_pred.days_until_stockout):
                continue

            for batch in batches_by_fac_med.get((donor_fac.id, med.id), []):
                b_avail = batch_available.get(batch.id, 0)
                if b_avail <= 0:
                    continue
                # Hard Constraint: remaining shelf life must exceed transit + at least 3 usable days
                usable_days = batch.days_to_expiry - transit_days
                if usable_days < 3.0:
                    continue

                # Also ensure recipient can actually consume the transferred expiring units before expiry
                max_recipient_consumable = max(
                    1, int(math.floor(usable_days * recipient_pred.effective_daily_demand))
                )
                transferable = min(remaining_need, donor_surplus, b_avail, max_recipient_consumable)
                if transferable <= 0:
                    continue

                exp_info = expiry_map.get(batch.id)
                salvaged = min(transferable, exp_info.units_at_risk) if exp_info else 0
                score = (salvaged * 12.0) + (transferable * 2.0) - (distance_km * 0.4)
                candidates.append(
                    (score, donor_fac, batch, transferable, distance_km, transit_hours, salvaged)
                )

        # Pick best candidate(s) until remaining_need is met
        candidates.sort(key=lambda item: item[0], reverse=True)
        for score, donor_fac, batch, _, distance_km, transit_hours, _ in candidates:
            if remaining_need <= 0:
                break

            donor_pred = pred_map[(donor_fac.id, med.id)]
            donor_curr = facility_stock[(donor_fac.id, med.id)]
            donor_floor = math.ceil(donor_pred.safety_stock + donor_pred.effective_daily_demand * 3.0)
            donor_surplus = donor_curr - donor_floor
            b_avail = batch_available[batch.id]
            usable_days = batch.days_to_expiry - (transit_hours / 24.0)
            max_recipient_consumable = max(
                1, int(math.floor(usable_days * recipient_pred.effective_daily_demand))
            )

            qty = min(remaining_need, donor_surplus, b_avail, max_recipient_consumable)
            if qty <= 0:
                continue

            exp_info = expiry_map.get(batch.id)
            salvaged = min(qty, exp_info.units_at_risk) if exp_info else 0
            savings = round(salvaged * med.unit_cost_usd, 2)

            donor_remaining = donor_curr - qty
            facility_stock[(donor_fac.id, med.id)] = donor_remaining
            batch_available[batch.id] = b_avail - qty
            remaining_need -= qty

            days_before = recipient_pred.days_until_stockout
            days_after = round(
                (recipient_pred.current_stock + committed_by_pair.get((rec_fac.id, med.id), 0) + qty)
                / max(recipient_pred.effective_daily_demand, 0.1),
                1,
            )
            committed_by_pair[(rec_fac.id, med.id)] = (
                committed_by_pair.get((rec_fac.id, med.id), 0) + qty
            )

            constraints = [
                f"Donor safety buffer preserved ({donor_remaining} >= {donor_pred.safety_stock:.0f} {med.unit})",
                f"Transit window valid ({transit_hours}h < {days_before:.1f}d stockout)",
                f"Shelf-life valid (Lot {batch.lot_number}: {batch.days_to_expiry}d > transit + usage)",
            ]
            if med.requires_cold_chain:
                constraints.append("Cold-chain validated at both facilities")

            rationale_parts = [
                f"Transfer {qty} {med.unit} of {med.name} (Lot {batch.lot_number}) from "
                f"{donor_fac.short_code} to {rec_fac.short_code} ({distance_km} km, ~{transit_hours}h)."
            ]
            if salvaged > 0:
                rationale_parts.append(
                    f"Prevents {salvaged} expiring units (${savings:,.2f}) from wastage while extending "
                    f"{rec_fac.short_code} coverage from {days_before:.1f}d to {days_after:.1f}d."
                )
            else:
                rationale_parts.append(
                    f"Extends {rec_fac.short_code} coverage from {days_before:.1f}d to {days_after:.1f}d."
                )

            new_proposals.append(
                TransferProposal(
                    id=f"TRF-{proposal_counter:03d}",
                    from_facility_id=donor_fac.id,
                    from_facility_name=donor_fac.name,
                    to_facility_id=rec_fac.id,
                    to_facility_name=rec_fac.name,
                    medicine_id=med.id,
                    medicine_name=med.name,
                    batch_id=batch.id,
                    lot_number=batch.lot_number,
                    quantity=qty,
                    transit_hours=transit_hours,
                    distance_km=distance_km,
                    salvaged_expiring_units=salvaged,
                    estimated_savings_usd=savings,
                    recipient_days_before=days_before,
                    recipient_days_after=days_after,
                    donor_remaining_stock=donor_remaining,
                    donor_safety_stock=donor_pred.safety_stock,
                    priority_score=round(score, 1),
                    status=TransferStatus.PROPOSED,
                    constraints_checked=constraints,
                    rationale=" ".join(rationale_parts),
                )
            )
            proposal_counter += 1

    return retained_proposals + new_proposals
