"""Medicine Expiry Intelligence engine (FEFO batch simulation).

Simulates First-Expired, First-Out (FEFO) consumption across batches at each
facility to quantify units projected to expire before being consumed.
"""

from __future__ import annotations

from app.models import (
    Batch,
    ExpiryAction,
    ExpiryRisk,
    Facility,
    Medicine,
    StockoutPrediction,
)


def analyze_expiry_risks(
    facilities: list[Facility],
    medicines: list[Medicine],
    batches: list[Batch],
    predictions: list[StockoutPrediction],
    expiry_horizon_days: int = 35,
) -> list[ExpiryRisk]:
    """Simulate FEFO batch consumption and flag wastage risks within horizon."""
    fac_map = {f.id: f for f in facilities}
    med_map = {m.id: m for m in medicines}
    demand_map = {
        (p.facility_id, p.medicine_id): p.effective_daily_demand for p in predictions
    }

    # Group batches per (facility_id, medicine_id) ordered earliest-expiring first (FEFO)
    grouped: dict[tuple[str, str], list[Batch]] = {}
    for batch in batches:
        if batch.quantity <= 0:
            continue
        grouped.setdefault((batch.facility_id, batch.medicine_id), []).append(batch)

    risks: list[ExpiryRisk] = []
    for (fac_id, med_id), fac_batches in grouped.items():
        fac = fac_map.get(fac_id)
        med = med_map.get(med_id)
        if fac is None or med is None:
            continue

        daily_demand = demand_map.get((fac_id, med_id), 1.0)
        sorted_batches = sorted(fac_batches, key=lambda b: b.days_to_expiry)

        cumulative_days_consumed = 0.0
        for batch in sorted_batches:
            # Time window available for this batch before it expires under FEFO
            available_days = max(0.0, batch.days_to_expiry - cumulative_days_consumed)
            consumed_from_batch = min(batch.quantity, int(round(available_days * daily_demand)))
            days_used = consumed_from_batch / max(daily_demand, 0.05)
            cumulative_days_consumed += days_used

            units_at_risk = max(0, batch.quantity - consumed_from_batch)
            if batch.days_to_expiry <= expiry_horizon_days or units_at_risk > 0:
                if units_at_risk > 0:
                    action = ExpiryAction.REDISTRIBUTE_PRIORITY
                    explanation = (
                        f"Lot {batch.lot_number} ({batch.quantity} {med.unit}) expires in "
                        f"{batch.days_to_expiry}d. At {daily_demand:.2f}/day FEFO burn, only "
                        f"{consumed_from_batch} units will be used — {units_at_risk} units risk wastage."
                    )
                elif batch.days_to_expiry <= 18:
                    action = ExpiryAction.CONSUME_FIRST
                    explanation = (
                        f"Lot {batch.lot_number} expires in {batch.days_to_expiry}d; "
                        f"FEFO prioritization ensures all {batch.quantity} units are consumed in time."
                    )
                else:
                    action = ExpiryAction.MONITOR
                    explanation = (
                        f"Lot {batch.lot_number} expires in {batch.days_to_expiry}d "
                        f"and is projected to clear within normal consumption."
                    )

                risks.append(
                    ExpiryRisk(
                        batch_id=batch.id,
                        lot_number=batch.lot_number,
                        facility_id=fac.id,
                        facility_name=fac.name,
                        medicine_id=med.id,
                        medicine_name=med.name,
                        quantity=batch.quantity,
                        days_to_expiry=batch.days_to_expiry,
                        projected_consumed_before_expiry=consumed_from_batch,
                        units_at_risk=units_at_risk,
                        estimated_loss_usd=round(units_at_risk * med.unit_cost_usd, 2),
                        recommended_action=action,
                        explanation=explanation,
                    )
                )

    risks.sort(key=lambda r: (-r.units_at_risk, r.days_to_expiry))
    return risks
