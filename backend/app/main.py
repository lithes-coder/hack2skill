"""FastAPI entrypoint for MedSupply AI Supply-Chain Intelligence Platform."""

from __future__ import annotations

import os
from fastapi import FastAPI, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.engines.assistant import answer_assistant_query
from app.models import (
    AddBatchRequest,
    AssistantQueryRequest,
    AssistantResponse,
    CustomTransferRequest,
    DashboardSnapshot,
    DemandSpikeRequest,
    FacilityOfflineRequest,
    ProcurementOrderRequest,
    ScenarioSwitchRequest,
    TransferStatusUpdateRequest,
    UserRole,
)
from app.store import SupplyChainStore

settings = get_settings()
store = SupplyChainStore()

app = FastAPI(
    title="MedSupply AI",
    description="AI-powered medicine shortage prediction, expiry intelligence, and redistribution platform.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.allowed_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type", "X-Actor-Role"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    """Attach baseline HTTP security headers on every response."""
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self'; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data:; "
        "connect-src 'self'; "
        "font-src 'self' data:; "
        "frame-ancestors 'none'"
    )
    return response


def _parse_role(x_actor_role: str | None) -> UserRole:
    if not x_actor_role:
        return UserRole.PHARMACIST
    try:
        return UserRole(x_actor_role.lower().strip())
    except ValueError:
        return UserRole.VIEWER


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Liveness and readiness probe for Cloud Run."""
    return {"status": "ok", "service": "medsupply-ai"}


@app.get("/api/dashboard", response_model=DashboardSnapshot)
def get_dashboard() -> DashboardSnapshot:
    """Return full real-time intelligence snapshot across all 5 modules."""
    return store.snapshot()


@app.post("/api/scenarios/switch", response_model=DashboardSnapshot)
def switch_scenario(payload: ScenarioSwitchRequest) -> DashboardSnapshot:
    """Reset and load a curated supply-chain scenario."""
    return store.switch_scenario(payload.scenario_id)


@app.post("/api/inventory/batch", response_model=DashboardSnapshot)
def add_batch(
    payload: AddBatchRequest,
    x_actor_role: str | None = Header(default="pharmacist"),
) -> DashboardSnapshot:
    """Add a lot-tracked batch to a facility's inventory."""
    return store.add_batch(payload, _parse_role(x_actor_role))


@app.post("/api/simulate/day", response_model=DashboardSnapshot)
def simulate_day(
    x_actor_role: str | None = Header(default="pharmacist"),
) -> DashboardSnapshot:
    """Advance simulation by 1 day using FEFO consumption and batch aging."""
    return store.simulate_day(_parse_role(x_actor_role))


@app.post("/api/simulate/spike", response_model=DashboardSnapshot)
def simulate_demand_spike(
    payload: DemandSpikeRequest,
    x_actor_role: str | None = Header(default="pharmacist"),
) -> DashboardSnapshot:
    """Apply a demand multiplier to test resilience and forecast sensitivity."""
    return store.inject_demand_spike(payload, _parse_role(x_actor_role))


@app.patch("/api/facilities/{facility_id}/status", response_model=DashboardSnapshot)
def toggle_facility_status(
    facility_id: str,
    payload: FacilityOfflineRequest,
    x_actor_role: str | None = Header(default="admin"),
) -> DashboardSnapshot:
    """Simulate a facility disruption (offline/online)."""
    return store.toggle_facility_offline(facility_id, payload.is_offline, _parse_role(x_actor_role))


@app.post("/api/transfers", response_model=DashboardSnapshot)
def create_custom_transfer(payload: CustomTransferRequest) -> DashboardSnapshot:
    """Create a validated manual redistribution transfer proposal."""
    return store.create_custom_transfer(payload)


@app.patch("/api/transfers/{transfer_id}/status", response_model=DashboardSnapshot)
def update_transfer_status(
    transfer_id: str, payload: TransferStatusUpdateRequest
) -> DashboardSnapshot:
    """Approve, dispatch, or reject a redistribution proposal."""
    return store.update_transfer_status(transfer_id, payload)


@app.post("/api/procurement/{rec_id}/order", response_model=DashboardSnapshot)
def submit_procurement_order(
    rec_id: str, payload: ProcurementOrderRequest
) -> DashboardSnapshot:
    """Convert a procurement recommendation into a submitted supplier order."""
    return store.submit_procurement(rec_id, payload.actor_role)


@app.post("/api/assistant/query", response_model=AssistantResponse)
def query_assistant(payload: AssistantQueryRequest) -> AssistantResponse:
    """Answer natural-language supply-chain questions grounded in live state & UI context."""
    snap = store.snapshot()
    return answer_assistant_query(payload, snap)


@app.exception_handler(Exception)
async def safe_unhandled_exception(_request: Request, _exc: Exception):
    """Avoid leaking internal stack traces on unexpected errors."""
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal error occurred while processing the supply-chain request."},
    )


# Serve built frontend static assets in single-container Cloud Run deployments
if os.path.isdir(settings.static_dir):
    assets_dir = os.path.join(settings.static_dir, "assets")
    if os.path.isdir(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": "API endpoint not found"})
        candidate = os.path.join(settings.static_dir, full_path)
        if full_path and os.path.isfile(candidate):
            return FileResponse(candidate)
        index_path = os.path.join(settings.static_dir, "index.html")
        if os.path.isfile(index_path):
            return FileResponse(index_path)
        return JSONResponse(status_code=404, content={"detail": "Frontend build not found"})
