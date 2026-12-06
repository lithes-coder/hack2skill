"""Integration, security, RBAC, and AI assistant API tests."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app, store
from app.models import ScenarioId

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_store():
    store.switch_scenario(ScenarioId.PS_BENCHMARK)
    yield


def test_health_and_security_headers():
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"
    assert res.headers["X-Content-Type-Options"] == "nosniff"
    assert res.headers["X-Frame-Options"] == "DENY"
    assert "Content-Security-Policy" in res.headers


def test_dashboard_snapshot_and_scenario_switching():
    res = client.get("/api/dashboard")
    assert res.status_code == 200
    data = res.json()
    assert data["kpis"]["total_medicines_tracked"] == 6
    assert data["kpis"]["critical_within_4_days"] >= 1
    assert len(data["transfers"]) >= 1

    switch_res = client.post(
        "/api/scenarios/switch", json={"scenario_id": "outbreak_surge"}
    )
    assert switch_res.status_code == 200
    assert switch_res.json()["scenario_id"] == "outbreak_surge"


def test_rbac_blocks_viewer_and_allows_pharmacist_dispatch():
    snap = client.get("/api/dashboard").json()
    trf_id = snap["transfers"][0]["id"]
    to_fac = snap["transfers"][0]["to_facility_id"]
    med_id = snap["transfers"][0]["medicine_id"]
    qty = snap["transfers"][0]["quantity"]

    before_stock = next(
        p["current_stock"]
        for p in snap["predictions"]
        if p["facility_id"] == to_fac and p["medicine_id"] == med_id
    )

    # Viewer must receive 403 Forbidden
    denied = client.patch(
        f"/api/transfers/{trf_id}/status",
        json={"status": "APPROVED", "actor_role": "viewer", "note": "Attempt"},
    )
    assert denied.status_code == 403

    # Pharmacist cannot run admin-only network simulation or procurement
    sim_denied = client.post("/api/simulate/day", headers={"X-Actor-Role": "pharmacist"})
    assert sim_denied.status_code == 403

    # Pharmacist approves then dispatches
    approved = client.patch(
        f"/api/transfers/{trf_id}/status",
        json={"status": "APPROVED", "actor_role": "pharmacist", "note": "Cleared"},
    )
    assert approved.status_code == 200

    dispatched = client.patch(
        f"/api/transfers/{trf_id}/status",
        json={"status": "DISPATCHED", "actor_role": "pharmacist", "note": "Courier sent"},
    )
    assert dispatched.status_code == 200
    after_snap = dispatched.json()
    after_stock = next(
        p["current_stock"]
        for p in after_snap["predictions"]
        if p["facility_id"] == to_fac and p["medicine_id"] == med_id
    )
    assert after_stock == before_stock + qty


def test_input_validation_rejects_malformed_payloads():
    bad_batch = client.post(
        "/api/inventory/batch",
        headers={"X-Actor-Role": "pharmacist"},
        json={
            "facility_id": "fac-a",
            "medicine_id": "med-x",
            "quantity": -50,
            "days_to_expiry": 30,
            "lot_number": "BAD-1",
        },
    )
    assert bad_batch.status_code == 422

    bad_spike = client.post(
        "/api/simulate/spike",
        headers={"X-Actor-Role": "pharmacist"},
        json={"facility_id": "fac-a", "medicine_id": "med-x", "multiplier": 25.0},
    )
    assert bad_spike.status_code == 422


def test_simulation_and_procurement_workflow():
    sim_res = client.post("/api/simulate/day", headers={"X-Actor-Role": "admin"})
    assert sim_res.status_code == 200
    assert sim_res.json()["simulation_day"] == 2

    snap = sim_res.json()
    po_id = snap["procurements"][0]["id"]
    po_res = client.post(
        f"/api/procurement/{po_id}/order",
        json={"actor_role": "admin"},
    )
    assert po_res.status_code == 200
    updated_po = next(p for p in po_res.json()["procurements"] if p["id"] == po_id)
    assert updated_po["ordered"] is True


def test_context_aware_assistant_handles_what_if_and_expiry():
    what_if = client.post(
        "/api/assistant/query",
        json={
            "query": "What if demand spikes 50% at Facility A for Medicine X?",
            "context": {
                "active_tab": "predictions",
                "selected_facility_id": "fac-a",
                "selected_medicine_id": "med-x",
                "actor_role": "pharmacist",
            },
        },
    )
    assert what_if.status_code == 200
    body = what_if.json()
    assert "What-If Impact" in body["answer"]
    assert body["impact_summary"]["after_days"] < body["impact_summary"]["before_days"]
    assert len(body["suggested_actions"]) >= 1

    expiry_q = client.post(
        "/api/assistant/query",
        json={"query": "Which medicines are expiring soon and how much wastage can we save?"},
    )
    assert expiry_q.status_code == 200
    assert "Expiry Intelligence" in expiry_q.json()["answer"]
