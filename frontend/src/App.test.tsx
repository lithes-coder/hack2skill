import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { DashboardSnapshot } from "./types";

const MOCK_SNAPSHOT: DashboardSnapshot = {
  scenario_id: "ps_benchmark",
  scenario_name: "PS Reference Network",
  scenario_description: "Reference 3-facility example",
  simulation_day: 1,
  kpis: {
    total_medicines_tracked: 6,
    total_facilities: 4,
    at_risk_within_7_days: 4,
    critical_within_4_days: 2,
    expiring_soon_within_30_days: 3,
    units_at_expiry_risk: 48,
    suggested_transfers_count: 3,
    potential_savings_usd: 888,
    pending_procurements_count: 2,
  },
  facilities: [
    {
      id: "fac-a",
      name: "Facility A (Metro General)",
      short_code: "FAC-A",
      region: "Central",
      facility_type: "Hospital",
      has_cold_chain: true,
      latitude: 12.97,
      longitude: 77.59,
      map_x: 20,
      map_y: 55,
      is_offline: false,
    },
    {
      id: "fac-b",
      name: "Facility B (Northside Care)",
      short_code: "FAC-B",
      region: "North",
      facility_type: "Hub",
      has_cold_chain: true,
      latitude: 13.03,
      longitude: 77.59,
      map_x: 50,
      map_y: 25,
      is_offline: false,
    },
  ],
  medicines: [
    {
      id: "med-x",
      name: "Medicine X (Ceftriaxone 1g)",
      category: "Antibiotic",
      unit: "vials",
      unit_cost_usd: 18.5,
      lead_time_days: 6,
      safety_days: 7,
      target_coverage_days: 18,
      requires_cold_chain: false,
      criticality_weight: 2.4,
    },
  ],
  batches: [
    {
      id: "b-ax1",
      facility_id: "fac-a",
      medicine_id: "med-x",
      quantity: 5,
      days_to_expiry: 45,
      lot_number: "CX-101",
    },
  ],
  predictions: [
    {
      facility_id: "fac-a",
      facility_name: "Facility A (Metro General)",
      medicine_id: "med-x",
      medicine_name: "Medicine X (Ceftriaxone 1g)",
      current_stock: 5,
      effective_daily_demand: 1.25,
      trend_pct_per_day: 0,
      safety_stock: 8.8,
      days_until_stockout: 4.0,
      confidence: 0.95,
      risk_level: "CRITICAL",
      explanation: "FAC-A holds 5 vials — projected stockout in 4.0 days.",
      forecast_curve: [
        { day: 0, projected_stock: 5, lower_bound: 5, upper_bound: 5, safety_stock: 8.8 },
        { day: 4, projected_stock: 0, lower_bound: 0, upper_bound: 0, safety_stock: 8.8 },
      ],
    },
  ],
  expiry_risks: [],
  transfers: [
    {
      id: "TRF-001",
      from_facility_id: "fac-b",
      from_facility_name: "Facility B (Northside Care)",
      to_facility_id: "fac-a",
      to_facility_name: "Facility A (Metro General)",
      medicine_id: "med-x",
      medicine_name: "Medicine X (Ceftriaxone 1g)",
      batch_id: "b-bx1",
      lot_number: "CX-204",
      quantity: 18,
      transit_hours: 1.5,
      distance_km: 8.9,
      salvaged_expiring_units: 16,
      estimated_savings_usd: 296,
      recipient_days_before: 4.0,
      recipient_days_after: 18.4,
      donor_remaining_stock: 82,
      donor_safety_stock: 10.5,
      priority_score: 224.4,
      status: "PROPOSED",
      constraints_checked: ["Donor safety buffer preserved"],
      rationale: "Transfer 18 vials from FAC-B to FAC-A.",
      reviewed_by: null,
    },
  ],
  procurements: [],
  audit_log: [],
};

describe("MedSupply AI Command Center", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => MOCK_SNAPSHOT,
      })
    );
  });

  it("adapts navigation and visible data dynamically per role", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Last-Mile Healthcare Supply Intelligence")).toBeInTheDocument();
    });

    // Default Pharmacist role: shows My Inventory & Transfers, hides Procurement & Audit Trail
    expect(screen.getByRole("button", { name: /My Inventory/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Transfers/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Procurement/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Audit Trail/i })).not.toBeInTheDocument();

    // Switch to Admin: reveals Procurement & Audit Trail
    const roleSelect = screen.getByLabelText("Select operator authorization role");
    fireEvent.change(roleSelect, { target: { value: "admin" } });
    expect(screen.getByRole("button", { name: /Procurement/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Audit Trail" })).toBeInTheDocument();

    // Switch to Viewer: hides Inventory, Redistribution, Procurement; keeps Audit Trail
    fireEvent.change(roleSelect, { target: { value: "viewer" } });
    expect(screen.queryByRole("button", { name: /Inventory/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Redistribution/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Audit Trail" })).toBeInTheDocument();
  });

  it("opens AI Decision Assistant drawer with accessible controls", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /AI Assistant/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /AI Assistant/i }));
    expect(
      screen.getByRole("complementary", { name: "AI Decision Assistant" })
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Ask MedSupply AI a question")).toBeInTheDocument();
  });
});
