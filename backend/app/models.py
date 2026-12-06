"""Domain schemas and API contracts for MedSupply AI."""

from __future__ import annotations

from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class UserRole(str, Enum):
    """Authorization roles for supply-chain operations."""

    VIEWER = "viewer"
    PHARMACIST = "pharmacist"
    ADMIN = "admin"


class RiskLevel(str, Enum):
    """Stockout risk classification."""

    CRITICAL = "CRITICAL"
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    SAFE = "SAFE"


class ExpiryAction(str, Enum):
    """Recommended action for batches approaching expiration."""

    REDISTRIBUTE_PRIORITY = "REDISTRIBUTE_PRIORITY"
    CONSUME_FIRST = "CONSUME_FIRST"
    MONITOR = "MONITOR"


class TransferStatus(str, Enum):
    """Lifecycle states of a redistribution transfer proposal."""

    PROPOSED = "PROPOSED"
    APPROVED = "APPROVED"
    DISPATCHED = "DISPATCHED"
    REJECTED = "REJECTED"


class ProcurementUrgency(str, Enum):
    """Urgency tier for supplier replenishment orders."""

    IMMEDIATE = "IMMEDIATE"
    SOON = "SOON"
    PLANNED = "PLANNED"


class ScenarioId(str, Enum):
    """Built-in simulation scenarios."""

    PS_BENCHMARK = "ps_benchmark"
    OUTBREAK_SURGE = "outbreak_surge"
    COLD_CHAIN_EXPIRY = "cold_chain_expiry"


class Facility(BaseModel):
    """Healthcare facility node in the regional supply network."""

    id: str = Field(..., min_length=1, max_length=32)
    name: str = Field(..., min_length=2, max_length=80)
    short_code: str = Field(..., min_length=1, max_length=12)
    region: str = Field(..., min_length=2, max_length=60)
    facility_type: str = Field(..., min_length=2, max_length=40)
    has_cold_chain: bool = True
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    map_x: float = Field(..., ge=0.0, le=100.0)
    map_y: float = Field(..., ge=0.0, le=100.0)
    is_offline: bool = False


class Medicine(BaseModel):
    """Essential medicine metadata and procurement parameters."""

    id: str = Field(..., min_length=1, max_length=32)
    name: str = Field(..., min_length=2, max_length=80)
    category: str = Field(..., min_length=2, max_length=40)
    unit: str = Field(default="units", min_length=1, max_length=20)
    unit_cost_usd: float = Field(..., gt=0.0)
    lead_time_days: int = Field(..., ge=1, le=90)
    safety_days: int = Field(default=7, ge=1, le=30)
    target_coverage_days: int = Field(default=21, ge=7, le=90)
    requires_cold_chain: bool = False
    criticality_weight: float = Field(default=1.0, ge=0.5, le=3.0)


class Batch(BaseModel):
    """Lot-tracked inventory batch inside a facility."""

    id: str = Field(..., min_length=1, max_length=40)
    facility_id: str = Field(..., min_length=1, max_length=32)
    medicine_id: str = Field(..., min_length=1, max_length=32)
    quantity: int = Field(..., ge=0, le=1_000_000)
    days_to_expiry: int = Field(..., ge=0, le=1825)
    lot_number: str = Field(..., min_length=2, max_length=40)


class ConsumptionSeries(BaseModel):
    """14-day daily consumption history (oldest -> newest) for a facility & medicine."""

    facility_id: str
    medicine_id: str
    daily_history: list[float] = Field(..., min_length=7, max_length=60)
    demand_multiplier: float = Field(default=1.0, ge=0.1, le=5.0)
    pending_order_qty: int = Field(default=0, ge=0, le=1_000_000)


class ForecastPoint(BaseModel):
    """Single day point in a projected depletion curve."""

    day: int
    projected_stock: float
    lower_bound: float
    upper_bound: float
    safety_stock: float


class StockoutPrediction(BaseModel):
    """Predictive stockout intelligence output per facility & medicine."""

    facility_id: str
    facility_name: str
    medicine_id: str
    medicine_name: str
    current_stock: int
    effective_daily_demand: float
    trend_pct_per_day: float
    safety_stock: float
    days_until_stockout: float
    confidence: float
    risk_level: RiskLevel
    explanation: str
    forecast_curve: list[ForecastPoint]


class ExpiryRisk(BaseModel):
    """Medicine expiry intelligence output at batch level."""

    batch_id: str
    lot_number: str
    facility_id: str
    facility_name: str
    medicine_id: str
    medicine_name: str
    quantity: int
    days_to_expiry: int
    projected_consumed_before_expiry: int
    units_at_risk: int
    estimated_loss_usd: float
    recommended_action: ExpiryAction
    explanation: str


class TransferProposal(BaseModel):
    """Constraint-validated redistribution proposal between facilities."""

    id: str
    from_facility_id: str
    from_facility_name: str
    to_facility_id: str
    to_facility_name: str
    medicine_id: str
    medicine_name: str
    batch_id: str
    lot_number: str
    quantity: int = Field(..., gt=0)
    transit_hours: float = Field(..., gt=0.0)
    distance_km: float = Field(..., ge=0.0)
    salvaged_expiring_units: int = Field(default=0, ge=0)
    estimated_savings_usd: float = Field(default=0.0, ge=0.0)
    recipient_days_before: float
    recipient_days_after: float
    donor_remaining_stock: int
    donor_safety_stock: float
    priority_score: float
    status: TransferStatus = TransferStatus.PROPOSED
    constraints_checked: list[str]
    rationale: str
    reviewed_by: str | None = None


class ProcurementRecommendation(BaseModel):
    """Intelligent procurement recommendation factoring lead times & transfers."""

    id: str
    facility_id: str
    facility_name: str
    medicine_id: str
    medicine_name: str
    current_stock: int
    net_incoming_transfers: int
    pending_orders: int
    effective_daily_demand: float
    lead_time_days: int
    reorder_point: float
    recommended_order_qty: int
    estimated_cost_usd: float
    days_until_stockout_after_transfers: float
    urgency: ProcurementUrgency
    rationale: str
    ordered: bool = False


class AuditEntry(BaseModel):
    """Immutable audit log entry for security and accountability."""

    id: str
    timestamp: str
    actor_role: UserRole
    action: str
    target_id: str
    details: str


class DashboardKPIs(BaseModel):
    """Top-level command center metrics."""

    total_medicines_tracked: int
    total_facilities: int
    at_risk_within_7_days: int
    critical_within_4_days: int
    expiring_soon_within_30_days: int
    units_at_expiry_risk: int
    suggested_transfers_count: int
    potential_savings_usd: float
    pending_procurements_count: int


class DashboardSnapshot(BaseModel):
    """Complete live network intelligence snapshot."""

    scenario_id: ScenarioId
    scenario_name: str
    scenario_description: str
    simulation_day: int
    kpis: DashboardKPIs
    facilities: list[Facility]
    medicines: list[Medicine]
    batches: list[Batch]
    predictions: list[StockoutPrediction]
    expiry_risks: list[ExpiryRisk]
    transfers: list[TransferProposal]
    procurements: list[ProcurementRecommendation]
    audit_log: list[AuditEntry]


class AddBatchRequest(BaseModel):
    """Validated payload to add or replenish a medicine batch."""

    facility_id: str = Field(..., min_length=1, max_length=32)
    medicine_id: str = Field(..., min_length=1, max_length=32)
    quantity: int = Field(..., ge=1, le=100_000)
    days_to_expiry: int = Field(..., ge=1, le=1825)
    lot_number: str = Field(..., min_length=2, max_length=40)

    @field_validator("lot_number")
    @classmethod
    def clean_lot(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("lot_number cannot be blank")
        return cleaned


class DemandSpikeRequest(BaseModel):
    """Validated payload to simulate a demand shock on a facility/medicine."""

    facility_id: str = Field(..., min_length=1, max_length=32)
    medicine_id: str = Field(..., min_length=1, max_length=32)
    multiplier: float = Field(..., ge=0.2, le=4.0)


class TransferStatusUpdateRequest(BaseModel):
    """Authorized transition for a redistribution proposal."""

    status: Literal["APPROVED", "DISPATCHED", "REJECTED"]
    actor_role: UserRole
    note: str = Field(default="", max_length=240)


class CustomTransferRequest(BaseModel):
    """Manual transfer proposal submitted by an authorized operator."""

    from_facility_id: str = Field(..., min_length=1, max_length=32)
    to_facility_id: str = Field(..., min_length=1, max_length=32)
    medicine_id: str = Field(..., min_length=1, max_length=32)
    quantity: int = Field(..., ge=1, le=50_000)
    actor_role: UserRole


class ProcurementOrderRequest(BaseModel):
    """Submit a procurement recommendation as an active supplier order."""

    actor_role: UserRole


class ScenarioSwitchRequest(BaseModel):
    """Switch active simulation scenario."""

    scenario_id: ScenarioId


class FacilityOfflineRequest(BaseModel):
    """Toggle simulated offline/disrupted state for a facility."""

    is_offline: bool


class UserContext(BaseModel):
    """UI state context passed to the AI Decision Assistant."""

    active_tab: str = Field(default="dashboard", max_length=40)
    selected_facility_id: str | None = Field(default=None, max_length=32)
    selected_medicine_id: str | None = Field(default=None, max_length=32)
    actor_role: UserRole = UserRole.PHARMACIST


class AssistantQueryRequest(BaseModel):
    """Natural-language query to the context-aware AI assistant."""

    query: str = Field(..., min_length=2, max_length=600)
    context: UserContext = Field(default_factory=UserContext)


class AssistantSuggestedAction(BaseModel):
    """Interactive follow-up action rendered in the assistant drawer."""

    label: str
    action_type: Literal["navigate", "filter_medicine", "simulate_spike", "switch_scenario"]
    payload: dict[str, str | float]


class AssistantResponse(BaseModel):
    """Structured explainable answer from the AI Decision Assistant."""

    answer: str
    reasoning_bullets: list[str]
    impact_summary: dict[str, str | float | int] | None = None
    suggested_actions: list[AssistantSuggestedAction] = Field(default_factory=list)
    powered_by: str
