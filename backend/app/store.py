"""Thread-safe in-memory supply-chain state store and orchestrator."""

from __future__ import annotations

import math
from datetime import datetime, timezone
from threading import RLock
from uuid import uuid4

from fastapi import HTTPException, status

from app.data.scenarios import build_scenario
from app.engines.expiry import analyze_expiry_risks
from app.engines.forecasting import predict_stockouts
from app.engines.procurement import generate_procurement_plan
from app.engines.redistribution import compute_distance_and_transit, generate_redistribution_plan
from app.models import (
    AddBatchRequest,
    AuditEntry,
    Batch,
    CustomTransferRequest,
    DashboardKPIs,
    DashboardSnapshot,
    DemandSpikeRequest,
    RiskLevel,
    ScenarioId,
    TransferProposal,
    TransferStatus,
    TransferStatusUpdateRequest,
    UserRole,
)


class SupplyChainStore:
    """Manages active inventory, simulations, transfer approvals, and audit log."""

    def __init__(self, initial_scenario: ScenarioId = ScenarioId.PS_BENCHMARK) -> None:
        self._lock = RLock()
        self._load_scenario(initial_scenario)

    def _load_scenario(self, scenario_id: ScenarioId) -> None:
        seed = build_scenario(scenario_id)
        self._scenario_id = seed.scenario_id
        self._scenario_name = seed.name
        self._scenario_description = seed.description
        self._simulation_day = 1
        self._facilities = seed.facilities
        self._medicines = seed.medicines
        self._batches = seed.batches
        self._consumption = seed.consumption
        self._retained_transfers: list[TransferProposal] = []
        self._submitted_procurements: set[str] = set()
        self._audit_log: list[AuditEntry] = []
        self._record_audit(
            UserRole.ADMIN,
            "SCENARIO_LOADED",
            scenario_id.value,
            f"Initialized network with scenario '{seed.name}'.",
        )

    def _record_audit(self, role: UserRole, action: str, target_id: str, details: str) -> None:
        entry = AuditEntry(
            id=f"AUD-{uuid4().hex[:8].upper()}",
            timestamp=datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
            actor_role=role,
            action=action,
            target_id=target_id,
            details=details,
        )
        self._audit_log.insert(0, entry)
        self._audit_log = self._audit_log[:100]

    def _require_operator_role(
        self, role: UserRole, action_name: str, admin_only: bool = False
    ) -> None:
        if role == UserRole.VIEWER:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"Authorization denied: '{role.value}' role cannot {action_name}. "
                    "Switch to Pharmacist or Supply Chain Admin."
                ),
            )
        if admin_only and role != UserRole.ADMIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"Admin authorization required: '{role.value}' role cannot {action_name}."
                ),
            )

    def _find_facility(self, facility_id: str):
        for fac in self._facilities:
            if fac.id == facility_id:
                return fac
        raise HTTPException(status_code=404, detail=f"Facility '{facility_id}' not found.")

    def _find_medicine(self, medicine_id: str):
        for med in self._medicines:
            if med.id == medicine_id:
                return med
        raise HTTPException(status_code=404, detail=f"Medicine '{medicine_id}' not found.")

    def snapshot(self) -> DashboardSnapshot:
        """Compute a consistent real-time intelligence snapshot across all 5 engines."""
        with self._lock:
            predictions = predict_stockouts(
                self._facilities, self._medicines, self._batches, self._consumption
            )
            expiry_risks = analyze_expiry_risks(
                self._facilities, self._medicines, self._batches, predictions
            )
            transfers = generate_redistribution_plan(
                self._facilities,
                self._medicines,
                self._batches,
                predictions,
                expiry_risks,
                existing_proposals=self._retained_transfers,
            )
            procurements = generate_procurement_plan(
                self._medicines,
                predictions,
                self._consumption,
                transfers,
                submitted_order_ids=self._submitted_procurements,
            )

            at_risk_7d = sum(
                1
                for p in predictions
                if p.risk_level in (RiskLevel.CRITICAL, RiskLevel.HIGH)
            )
            critical_4d = sum(1 for p in predictions if p.days_until_stockout <= 4.5)
            expiring_30d = sum(1 for e in expiry_risks if e.days_to_expiry <= 30 and e.quantity > 0)
            units_at_risk = sum(e.units_at_risk for e in expiry_risks)
            active_transfers = [
                t for t in transfers if t.status in (TransferStatus.PROPOSED, TransferStatus.APPROVED)
            ]
            potential_savings = round(sum(t.estimated_savings_usd for t in active_transfers), 2)
            pending_proc = sum(1 for p in procurements if not p.ordered)

            kpis = DashboardKPIs(
                total_medicines_tracked=len(self._medicines),
                total_facilities=len(self._facilities),
                at_risk_within_7_days=at_risk_7d,
                critical_within_4_days=critical_4d,
                expiring_soon_within_30_days=expiring_30d,
                units_at_expiry_risk=units_at_risk,
                suggested_transfers_count=len(active_transfers),
                potential_savings_usd=potential_savings,
                pending_procurements_count=pending_proc,
            )

            return DashboardSnapshot(
                scenario_id=self._scenario_id,
                scenario_name=self._scenario_name,
                scenario_description=self._scenario_description,
                simulation_day=self._simulation_day,
                kpis=kpis,
                facilities=[f.model_copy() for f in self._facilities],
                medicines=[m.model_copy() for m in self._medicines],
                batches=[b.model_copy() for b in self._batches],
                predictions=predictions,
                expiry_risks=expiry_risks,
                transfers=transfers,
                procurements=procurements,
                audit_log=list(self._audit_log),
            )

    def switch_scenario(self, scenario_id: ScenarioId) -> DashboardSnapshot:
        with self._lock:
            self._load_scenario(scenario_id)
        return self.snapshot()

    def add_batch(self, req: AddBatchRequest, role: UserRole) -> DashboardSnapshot:
        with self._lock:
            self._require_operator_role(role, "add inventory batches")
            fac = self._find_facility(req.facility_id)
            med = self._find_medicine(req.medicine_id)
            batch_id = f"b-{uuid4().hex[:6]}"
            self._batches.append(
                Batch(
                    id=batch_id,
                    facility_id=req.facility_id,
                    medicine_id=req.medicine_id,
                    quantity=req.quantity,
                    days_to_expiry=req.days_to_expiry,
                    lot_number=req.lot_number,
                )
            )
            self._record_audit(
                role,
                "BATCH_ADDED",
                batch_id,
                f"Added {req.quantity} {med.unit} of {med.name} (Lot {req.lot_number}, {req.days_to_expiry}d exp) at {fac.short_code}.",
            )
        return self.snapshot()

    def inject_demand_spike(self, req: DemandSpikeRequest, role: UserRole) -> DashboardSnapshot:
        with self._lock:
            self._require_operator_role(role, "modify demand forecasts", admin_only=True)
            fac = self._find_facility(req.facility_id)
            med = self._find_medicine(req.medicine_id)
            updated = False
            for series in self._consumption:
                if series.facility_id == req.facility_id and series.medicine_id == req.medicine_id:
                    series.demand_multiplier = req.multiplier
                    updated = True
                    break
            if not updated:
                raise HTTPException(status_code=404, detail="Consumption stream not found for pair.")
            self._record_audit(
                role,
                "DEMAND_SIMULATED",
                f"{req.facility_id}/{req.medicine_id}",
                f"Set demand multiplier to {req.multiplier:.2f}x for {med.name} at {fac.short_code}.",
            )
        return self.snapshot()

    def simulate_day(self, role: UserRole) -> DashboardSnapshot:
        """Advance simulation by 1 day using FEFO consumption and batch aging."""
        with self._lock:
            self._require_operator_role(role, "advance simulation clock", admin_only=True)
            predictions = predict_stockouts(
                self._facilities, self._medicines, self._batches, self._consumption
            )
            demand_map = {(p.facility_id, p.medicine_id): p.effective_daily_demand for p in predictions}

            # Apply FEFO consumption per (facility, medicine)
            by_pair: dict[tuple[str, str], list[Batch]] = {}
            for batch in self._batches:
                by_pair.setdefault((batch.facility_id, batch.medicine_id), []).append(batch)

            new_batches: list[Batch] = []
            for key, pair_batches in by_pair.items():
                pair_batches.sort(key=lambda b: b.days_to_expiry)
                to_consume = int(round(demand_map.get(key, 1.0)))
                for batch in pair_batches:
                    used = min(batch.quantity, to_consume)
                    to_consume -= used
                    remaining = batch.quantity - used
                    aged_expiry = max(0, batch.days_to_expiry - 1)
                    if remaining > 0 and aged_expiry > 0:
                        batch.quantity = remaining
                        batch.days_to_expiry = aged_expiry
                        new_batches.append(batch)

            self._batches = new_batches
            self._simulation_day += 1
            self._record_audit(
                role,
                "SIMULATION_DAY_ADVANCED",
                f"DAY-{self._simulation_day}",
                f"Simulated daily FEFO consumption and batch aging to Day {self._simulation_day}.",
            )
        return self.snapshot()

    def toggle_facility_offline(self, facility_id: str, is_offline: bool, role: UserRole) -> DashboardSnapshot:
        with self._lock:
            self._require_operator_role(role, "change facility operational status", admin_only=True)
            fac = self._find_facility(facility_id)
            fac.is_offline = is_offline
            state_label = "OFFLINE (disrupted)" if is_offline else "ONLINE"
            self._record_audit(
                role,
                "FACILITY_STATUS_CHANGED",
                fac.id,
                f"Marked {fac.name} as {state_label}.",
            )
        return self.snapshot()

    def update_transfer_status(
        self, transfer_id: str, req: TransferStatusUpdateRequest
    ) -> DashboardSnapshot:
        with self._lock:
            self._require_operator_role(req.actor_role, "authorize or reject transfers")
            snap = self.snapshot()
            target = next((t for t in snap.transfers if t.id == transfer_id), None)
            if target is None:
                raise HTTPException(status_code=404, detail=f"Transfer '{transfer_id}' not found.")

            new_status = TransferStatus(req.status)
            if target.status == TransferStatus.DISPATCHED:
                raise HTTPException(
                    status_code=400, detail="Dispatched transfers cannot be modified."
                )

            # When DISPATCHED, execute physical stock movement between batches atomically
            if new_status == TransferStatus.DISPATCHED:
                src_batch = next((b for b in self._batches if b.id == target.batch_id), None)
                if src_batch is None or src_batch.quantity < target.quantity:
                    raise HTTPException(
                        status_code=409,
                        detail="Insufficient batch inventory remaining to dispatch this transfer.",
                    )
                src_batch.quantity -= target.quantity
                if src_batch.quantity == 0:
                    self._batches = [b for b in self._batches if b.id != src_batch.id]

                self._batches.append(
                    Batch(
                        id=f"b-{uuid4().hex[:6]}",
                        facility_id=target.to_facility_id,
                        medicine_id=target.medicine_id,
                        quantity=target.quantity,
                        days_to_expiry=max(1, src_batch.days_to_expiry),
                        lot_number=target.lot_number,
                    )
                )

            updated = target.model_copy(
                update={"status": new_status, "reviewed_by": req.actor_role.value}
            )
            self._retained_transfers = [
                t for t in self._retained_transfers if t.id != transfer_id
            ]
            # Dispatched transfers already moved physical inventory, so no longer keep as pending lock
            if new_status != TransferStatus.DISPATCHED:
                self._retained_transfers.append(updated)

            note_suffix = f" Note: {req.note}" if req.note.strip() else ""
            self._record_audit(
                req.actor_role,
                f"TRANSFER_{new_status.value}",
                transfer_id,
                f"{target.from_facility_name} -> {target.to_facility_name}: "
                f"{target.quantity} {target.medicine_name}.{note_suffix}",
            )
        return self.snapshot()

    def create_custom_transfer(self, req: CustomTransferRequest) -> DashboardSnapshot:
        with self._lock:
            self._require_operator_role(req.actor_role, "create transfer proposals")
            if req.from_facility_id == req.to_facility_id:
                raise HTTPException(status_code=400, detail="Source and destination must differ.")
            src = self._find_facility(req.from_facility_id)
            dst = self._find_facility(req.to_facility_id)
            med = self._find_medicine(req.medicine_id)
            if med.requires_cold_chain and (not src.has_cold_chain or not dst.has_cold_chain):
                raise HTTPException(
                    status_code=400, detail="Cold-chain capability missing on selected route."
                )

            fac_batches = sorted(
                [
                    b
                    for b in self._batches
                    if b.facility_id == src.id and b.medicine_id == med.id and b.quantity > 0
                ],
                key=lambda b: b.days_to_expiry,
            )
            total_avail = sum(b.quantity for b in fac_batches)
            if total_avail < req.quantity:
                raise HTTPException(
                    status_code=409,
                    detail=f"{src.short_code} only has {total_avail} {med.unit} available.",
                )

            chosen_batch = next((b for b in fac_batches if b.quantity >= req.quantity), fac_batches[0])
            qty = min(req.quantity, chosen_batch.quantity)
            road_km, transit_hours = compute_distance_and_transit(src, dst)
            snap = self.snapshot()
            rec_pred = next(
                (p for p in snap.predictions if p.facility_id == dst.id and p.medicine_id == med.id),
                None,
            )
            donor_pred = next(
                (p for p in snap.predictions if p.facility_id == src.id and p.medicine_id == med.id),
                None,
            )
            days_before = rec_pred.days_until_stockout if rec_pred else 5.0
            rec_demand = rec_pred.effective_daily_demand if rec_pred else 1.0
            days_after = round(
                ((rec_pred.current_stock if rec_pred else 0) + qty) / max(rec_demand, 0.1), 1
            )
            donor_rem = total_avail - qty
            donor_safe = donor_pred.safety_stock if donor_pred else 10.0

            if donor_rem < donor_safe:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        f"Safety-stock guardrail blocked transfer: {src.short_code} would drop to "
                        f"{donor_rem} {med.unit} (below {donor_safe:.0f} safety stock)."
                    ),
                )

            prop_id = f"TRF-M{uuid4().hex[:4].upper()}"
            proposal = TransferProposal(
                id=prop_id,
                from_facility_id=src.id,
                from_facility_name=src.name,
                to_facility_id=dst.id,
                to_facility_name=dst.name,
                medicine_id=med.id,
                medicine_name=med.name,
                batch_id=chosen_batch.id,
                lot_number=chosen_batch.lot_number,
                quantity=qty,
                transit_hours=transit_hours,
                distance_km=road_km,
                salvaged_expiring_units=0,
                estimated_savings_usd=0.0,
                recipient_days_before=days_before,
                recipient_days_after=days_after,
                donor_remaining_stock=donor_rem,
                donor_safety_stock=donor_safe,
                priority_score=round(qty * 2.0, 1),
                status=TransferStatus.APPROVED,
                constraints_checked=[
                    f"Donor safety buffer preserved ({donor_rem} >= {donor_safe:.0f} {med.unit})",
                    f"Operator validated ({req.actor_role.value})",
                ],
                rationale=f"Manual operator transfer of {qty} {med.unit} from {src.short_code} to {dst.short_code}.",
                reviewed_by=req.actor_role.value,
            )
            self._retained_transfers.append(proposal)
            self._record_audit(
                req.actor_role,
                "MANUAL_TRANSFER_CREATED",
                prop_id,
                f"Created & approved {qty} {med.unit} of {med.name} ({src.short_code} -> {dst.short_code}).",
            )
        return self.snapshot()

    def submit_procurement(self, rec_id: str, role: UserRole) -> DashboardSnapshot:
        with self._lock:
            self._require_operator_role(role, "submit purchase orders", admin_only=True)
            snap = self.snapshot()
            rec = next((p for p in snap.procurements if p.id == rec_id), None)
            if rec is None:
                raise HTTPException(status_code=404, detail=f"Procurement '{rec_id}' not found.")
            if rec.ordered:
                return snap

            self._submitted_procurements.add(rec_id)
            for series in self._consumption:
                if series.facility_id == rec.facility_id and series.medicine_id == rec.medicine_id:
                    series.pending_order_qty += rec.recommended_order_qty
                    break
            self._record_audit(
                role,
                "PROCUREMENT_SUBMITTED",
                rec_id,
                f"Submitted PO for {rec.recommended_order_qty} {rec.medicine_name} to {rec.facility_name} "
                f"(Est. ${rec.estimated_cost_usd:,.2f}).",
            )
        return self.snapshot()
