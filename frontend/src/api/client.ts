import type {
  AssistantResponse,
  DashboardSnapshot,
  NavTab,
  ScenarioId,
  UserRole,
} from "../types";

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = (await res.json()) as { detail?: string };
      if (err.detail) message = err.detail;
    } catch {
      // ignore non-json error bodies
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export const apiClient = {
  getDashboard: (): Promise<DashboardSnapshot> =>
    requestJson<DashboardSnapshot>("/api/dashboard"),

  switchScenario: (scenarioId: ScenarioId): Promise<DashboardSnapshot> =>
    requestJson<DashboardSnapshot>("/api/scenarios/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenario_id: scenarioId }),
    }),

  simulateDay: (role: UserRole): Promise<DashboardSnapshot> =>
    requestJson<DashboardSnapshot>("/api/simulate/day", {
      method: "POST",
      headers: { "X-Actor-Role": role },
    }),

  addBatch: (
    payload: {
      facility_id: string;
      medicine_id: string;
      quantity: number;
      days_to_expiry: number;
      lot_number: string;
    },
    role: UserRole
  ): Promise<DashboardSnapshot> =>
    requestJson<DashboardSnapshot>("/api/inventory/batch", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Actor-Role": role,
      },
      body: JSON.stringify(payload),
    }),

  simulateSpike: (
    payload: { facility_id: string; medicine_id: string; multiplier: number },
    role: UserRole
  ): Promise<DashboardSnapshot> =>
    requestJson<DashboardSnapshot>("/api/simulate/spike", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Actor-Role": role,
      },
      body: JSON.stringify(payload),
    }),

  toggleFacilityStatus: (
    facilityId: string,
    isOffline: boolean,
    role: UserRole
  ): Promise<DashboardSnapshot> =>
    requestJson<DashboardSnapshot>(`/api/facilities/${facilityId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "X-Actor-Role": role,
      },
      body: JSON.stringify({ is_offline: isOffline }),
    }),

  updateTransferStatus: (
    transferId: string,
    status: "APPROVED" | "DISPATCHED" | "REJECTED",
    role: UserRole,
    note = ""
  ): Promise<DashboardSnapshot> =>
    requestJson<DashboardSnapshot>(`/api/transfers/${transferId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, actor_role: role, note }),
    }),

  createCustomTransfer: (payload: {
    from_facility_id: string;
    to_facility_id: string;
    medicine_id: string;
    quantity: number;
    actor_role: UserRole;
  }): Promise<DashboardSnapshot> =>
    requestJson<DashboardSnapshot>("/api/transfers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  submitProcurement: (recId: string, role: UserRole): Promise<DashboardSnapshot> =>
    requestJson<DashboardSnapshot>(`/api/procurement/${recId}/order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actor_role: role }),
    }),

  queryAssistant: (
    query: string,
    context: {
      active_tab: NavTab;
      selected_facility_id: string | null;
      selected_medicine_id: string | null;
      actor_role: UserRole;
    }
  ): Promise<AssistantResponse> =>
    requestJson<AssistantResponse>("/api/assistant/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, context }),
    }),
};
