export type UserRole = "viewer" | "pharmacist" | "admin";
export type RiskLevel = "CRITICAL" | "HIGH" | "MEDIUM" | "SAFE";
export type ExpiryAction = "REDISTRIBUTE_PRIORITY" | "CONSUME_FIRST" | "MONITOR";
export type TransferStatus = "PROPOSED" | "APPROVED" | "DISPATCHED" | "REJECTED";
export type ProcurementUrgency = "IMMEDIATE" | "SOON" | "PLANNED";
export type ScenarioId = "ps_benchmark" | "outbreak_surge" | "cold_chain_expiry";

export type NavTab =
  | "dashboard"
  | "inventory"
  | "predictions"
  | "redistribution"
  | "procurement"
  | "audit";

export interface Facility {
  id: string;
  name: string;
  short_code: string;
  region: string;
  facility_type: string;
  has_cold_chain: boolean;
  latitude: number;
  longitude: number;
  map_x: number;
  map_y: number;
  is_offline: boolean;
}

export interface Medicine {
  id: string;
  name: string;
  category: string;
  unit: string;
  unit_cost_usd: number;
  lead_time_days: number;
  safety_days: number;
  target_coverage_days: number;
  requires_cold_chain: boolean;
  criticality_weight: number;
}

export interface Batch {
  id: string;
  facility_id: string;
  medicine_id: string;
  quantity: number;
  days_to_expiry: number;
  lot_number: string;
}

export interface ForecastPoint {
  day: number;
  projected_stock: number;
  lower_bound: number;
  upper_bound: number;
  safety_stock: number;
}

export interface StockoutPrediction {
  facility_id: string;
  facility_name: string;
  medicine_id: string;
  medicine_name: string;
  current_stock: number;
  effective_daily_demand: number;
  trend_pct_per_day: number;
  safety_stock: number;
  days_until_stockout: number;
  confidence: number;
  risk_level: RiskLevel;
  explanation: string;
  forecast_curve: ForecastPoint[];
}

export interface ExpiryRisk {
  batch_id: string;
  lot_number: string;
  facility_id: string;
  facility_name: string;
  medicine_id: string;
  medicine_name: string;
  quantity: number;
  days_to_expiry: number;
  projected_consumed_before_expiry: number;
  units_at_risk: number;
  estimated_loss_usd: number;
  recommended_action: ExpiryAction;
  explanation: string;
}

export interface TransferProposal {
  id: string;
  from_facility_id: string;
  from_facility_name: string;
  to_facility_id: string;
  to_facility_name: string;
  medicine_id: string;
  medicine_name: string;
  batch_id: string;
  lot_number: string;
  quantity: number;
  transit_hours: number;
  distance_km: number;
  salvaged_expiring_units: number;
  estimated_savings_usd: number;
  recipient_days_before: number;
  recipient_days_after: number;
  donor_remaining_stock: number;
  donor_safety_stock: number;
  priority_score: number;
  status: TransferStatus;
  constraints_checked: string[];
  rationale: string;
  reviewed_by: string | null;
}

export interface ProcurementRecommendation {
  id: string;
  facility_id: string;
  facility_name: string;
  medicine_id: string;
  medicine_name: string;
  current_stock: number;
  net_incoming_transfers: number;
  pending_orders: number;
  effective_daily_demand: number;
  lead_time_days: number;
  reorder_point: number;
  recommended_order_qty: number;
  estimated_cost_usd: number;
  days_until_stockout_after_transfers: number;
  urgency: ProcurementUrgency;
  rationale: string;
  ordered: boolean;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor_role: UserRole;
  action: string;
  target_id: string;
  details: string;
}

export interface DashboardKPIs {
  total_medicines_tracked: number;
  total_facilities: number;
  at_risk_within_7_days: number;
  critical_within_4_days: number;
  expiring_soon_within_30_days: number;
  units_at_expiry_risk: number;
  suggested_transfers_count: number;
  potential_savings_usd: number;
  pending_procurements_count: number;
}

export interface DashboardSnapshot {
  scenario_id: ScenarioId;
  scenario_name: string;
  scenario_description: string;
  simulation_day: number;
  kpis: DashboardKPIs;
  facilities: Facility[];
  medicines: Medicine[];
  batches: Batch[];
  predictions: StockoutPrediction[];
  expiry_risks: ExpiryRisk[];
  transfers: TransferProposal[];
  procurements: ProcurementRecommendation[];
  audit_log: AuditEntry[];
}

export interface AssistantSuggestedAction {
  label: string;
  action_type: "navigate" | "filter_medicine" | "simulate_spike" | "switch_scenario";
  payload: Record<string, string | number>;
}

export interface AssistantResponse {
  answer: string;
  reasoning_bullets: string[];
  impact_summary: Record<string, string | number> | null;
  suggested_actions: AssistantSuggestedAction[];
  powered_by: string;
}
