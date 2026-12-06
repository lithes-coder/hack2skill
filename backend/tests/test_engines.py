"""Unit tests for forecasting, expiry, redistribution, and procurement engines."""

from __future__ import annotations

from app.data.scenarios import build_scenario
from app.engines.expiry import analyze_expiry_risks
from app.engines.forecasting import predict_stockouts
from app.engines.procurement import generate_procurement_plan
from app.engines.redistribution import generate_redistribution_plan
from app.models import RiskLevel, ScenarioId


def test_ps_benchmark_exact_matrix_and_four_day_stockout():
    seed = build_scenario(ScenarioId.PS_BENCHMARK)
    predictions = predict_stockouts(
        seed.facilities, seed.medicines, seed.batches, seed.consumption
    )

    med_x_a = next(
        p for p in predictions if p.facility_id == "fac-a" and p.medicine_id == "med-x"
    )
    assert med_x_a.current_stock == 5
    assert med_x_a.days_until_stockout == 4.0
    assert med_x_a.risk_level == RiskLevel.CRITICAL

    # Verify reference matrix totals for A, B, C across X, Y, Z
    totals = {
        (p.facility_id, p.medicine_id): p.current_stock for p in predictions
    }
    assert totals[("fac-a", "med-x")] == 5
    assert totals[("fac-b", "med-x")] == 100
    assert totals[("fac-c", "med-x")] == 20
    assert totals[("fac-a", "med-y")] == 80
    assert totals[("fac-b", "med-y")] == 10
    assert totals[("fac-c", "med-y")] == 15
    assert totals[("fac-a", "med-z")] == 20
    assert totals[("fac-b", "med-z")] == 15
    assert totals[("fac-c", "med-z")] == 120


def test_expiry_and_redistribution_salvage_and_safety_stock():
    seed = build_scenario(ScenarioId.PS_BENCHMARK)
    predictions = predict_stockouts(
        seed.facilities, seed.medicines, seed.batches, seed.consumption
    )
    expiry_risks = analyze_expiry_risks(
        seed.facilities, seed.medicines, seed.batches, predictions
    )

    bx1_risk = next(r for r in expiry_risks if r.batch_id == "b-bx1")
    assert bx1_risk.units_at_risk > 0

    transfers = generate_redistribution_plan(
        seed.facilities, seed.medicines, seed.batches, predictions, expiry_risks
    )

    # Facility B must be recommended to transfer Medicine X to Facility A
    med_x_transfer = next(
        t
        for t in transfers
        if t.medicine_id == "med-x"
        and t.from_facility_id == "fac-b"
        and t.to_facility_id == "fac-a"
    )
    assert med_x_transfer.salvaged_expiring_units > 0
    assert med_x_transfer.recipient_days_after > med_x_transfer.recipient_days_before
    # Donor safety buffer invariant
    for trf in transfers:
        assert trf.donor_remaining_stock >= trf.donor_safety_stock


def test_cold_chain_and_offline_constraints_respected():
    seed = build_scenario(ScenarioId.PS_BENCHMARK)
    # Disable cold-chain at Facility A and mark Facility C offline
    for fac in seed.facilities:
        if fac.id == "fac-a":
            fac.has_cold_chain = False
        if fac.id == "fac-c":
            fac.is_offline = True

    predictions = predict_stockouts(
        seed.facilities, seed.medicines, seed.batches, seed.consumption
    )
    expiry_risks = analyze_expiry_risks(
        seed.facilities, seed.medicines, seed.batches, predictions
    )
    transfers = generate_redistribution_plan(
        seed.facilities, seed.medicines, seed.batches, predictions, expiry_risks
    )

    # No cold-chain Medicine Y transfers from Facility A, and no transfers involving offline Facility C
    for trf in transfers:
        assert trf.from_facility_id != "fac-c" and trf.to_facility_id != "fac-c"
        if trf.medicine_id == "med-y":
            assert trf.from_facility_id != "fac-a" and trf.to_facility_id != "fac-a"


def test_procurement_triggers_when_network_transfers_insufficient():
    seed = build_scenario(ScenarioId.PS_BENCHMARK)
    predictions = predict_stockouts(
        seed.facilities, seed.medicines, seed.batches, seed.consumption
    )
    expiry_risks = analyze_expiry_risks(
        seed.facilities, seed.medicines, seed.batches, predictions
    )
    transfers = generate_redistribution_plan(
        seed.facilities, seed.medicines, seed.batches, predictions, expiry_risks
    )
    procurements = generate_procurement_plan(
        seed.medicines, predictions, seed.consumption, transfers
    )

    epi_orders = [p for p in procurements if p.medicine_id == "med-epi"]
    assert len(epi_orders) >= 1
    assert epi_orders[0].recommended_order_qty > 0
