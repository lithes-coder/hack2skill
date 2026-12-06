import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Bot,
  Boxes,
  Clock,
  FastForward,
  LayoutDashboard,
  Pill,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { apiClient } from "./api/client";
import { AssistantPanel } from "./components/AssistantPanel";
import { AuditView } from "./components/AuditView";
import { ForecastChart } from "./components/ForecastChart";
import { InventoryView } from "./components/InventoryView";
import { NetworkMap } from "./components/NetworkMap";
import { PredictionsView } from "./components/PredictionsView";
import { ProcurementView } from "./components/ProcurementView";
import { RedistributionView } from "./components/RedistributionView";
import { RiskBadge } from "./components/RiskBadge";
import type {
  AssistantSuggestedAction,
  DashboardSnapshot,
  NavTab,
  ScenarioId,
  UserRole,
} from "./types";

const NAV_ITEMS: { id: NavTab; label: string; Icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { id: "inventory", label: "Inventory", Icon: Boxes },
  { id: "predictions", label: "Predictions", Icon: TrendingUp },
  { id: "redistribution", label: "Redistribution", Icon: ArrowLeftRight },
  { id: "procurement", label: "Procurement", Icon: ShoppingCart },
  { id: "audit", label: "Audit Trail", Icon: ShieldCheck },
];

export function App() {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [actorRole, setActorRole] = useState<UserRole>("pharmacist");
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);
  const [selectedMedicineId, setSelectedMedicineId] = useState<string | null>(null);
  const [selectedPredKey, setSelectedPredKey] = useState<string>("fac-a:med-x");
  const [assistantOpen, setAssistantOpen] = useState<boolean>(false);

  const loadInitial = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getDashboard();
      setSnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load supply-chain intelligence.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadInitial();
  }, []);

  const runMutation = async (
    action: () => Promise<DashboardSnapshot>,
    successMsg?: string
  ) => {
    setBusy(true);
    setError(null);
    try {
      const next = await action();
      setSnapshot(next);
      if (successMsg) setStatusBanner(successMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed.");
    } finally {
      setBusy(false);
    }
  };

  const featuredPrediction = useMemo(() => {
    if (!snapshot || snapshot.predictions.length === 0) return null;
    if (selectedFacilityId || selectedMedicineId) {
      const match = snapshot.predictions.find(
        (p) =>
          (!selectedFacilityId || p.facility_id === selectedFacilityId) &&
          (!selectedMedicineId || p.medicine_id === selectedMedicineId)
      );
      if (match) return match;
    }
    return (
      snapshot.predictions.find((p) => `${p.facility_id}:${p.medicine_id}` === selectedPredKey) ??
      snapshot.predictions[0]
    );
  }, [snapshot, selectedFacilityId, selectedMedicineId, selectedPredKey]);

  const handleAssistantAction = (action: AssistantSuggestedAction) => {
    if (action.action_type === "navigate") {
      setActiveTab(action.payload.tab as NavTab);
    } else if (action.action_type === "filter_medicine") {
      const medId = String(action.payload.medicine_id);
      setSelectedMedicineId(medId);
      setActiveTab("predictions");
    } else if (action.action_type === "simulate_spike") {
      void runMutation(
        () =>
          apiClient.simulateSpike(
            {
              facility_id: String(action.payload.facility_id),
              medicine_id: String(action.payload.medicine_id),
              multiplier: Number(action.payload.multiplier),
            },
            actorRole
          ),
        "Applied assistant what-if demand shock to live forecast."
      );
    }
  };

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-sky-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <div className="flex min-h-screen flex-col lg:flex-row">
        {/* Sidebar Navigation */}
        <aside className="border-b border-navy-800 bg-navy-900/95 lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between px-5 py-4 lg:border-b lg:border-navy-800">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40">
                <Activity className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-bold tracking-tight text-white">MedSupply AI</p>
                <p className="text-[11px] text-sky-300">Predict · Plan · Prevent</p>
              </div>
            </div>
          </div>

          <nav aria-label="Primary sections" className="flex gap-1 overflow-x-auto px-3 py-2 lg:flex-col lg:py-4">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                    active
                      ? "bg-sky-600 text-white shadow-sm"
                      : "text-slate-300 hover:bg-navy-800 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {snapshot && (
            <div className="hidden border-t border-navy-800 p-4 lg:block">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Active Scenario
              </p>
              <p className="mt-1 text-xs font-medium text-slate-100">{snapshot.scenario_name}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                {snapshot.scenario_description}
              </p>
            </div>
          )}
        </aside>

        {/* Main Workspace */}
        <div className="flex flex-1 flex-col">
          <header className="border-b border-navy-800 bg-navy-900/70 px-5 py-3.5 backdrop-blur">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-bold text-white sm:text-xl">
                  Last-Mile Healthcare Supply Intelligence
                </h1>
                <p className="text-xs text-slate-300">
                  {snapshot
                    ? `Simulation Day ${snapshot.simulation_day} · ${snapshot.kpis.total_facilities} Facilities Connected`
                    : "Connecting to intelligence engine..."}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Scenario Selector */}
                <div>
                  <label htmlFor="scenario-select" className="sr-only">
                    Select simulation scenario
                  </label>
                  <select
                    id="scenario-select"
                    value={snapshot?.scenario_id ?? "ps_benchmark"}
                    disabled={busy || !snapshot}
                    onChange={(e) =>
                      void runMutation(
                        () => apiClient.switchScenario(e.target.value as ScenarioId),
                        `Switched scenario to ${e.target.options[e.target.selectedIndex].text}.`
                      )
                    }
                    className="rounded-lg border border-navy-700 bg-navy-950 px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="ps_benchmark">PS Benchmark (Facilities A, B, C & D)</option>
                    <option value="outbreak_surge">Respiratory Outbreak Surge</option>
                    <option value="cold_chain_expiry">Cold-Chain & Expiry Crisis</option>
                  </select>
                </div>

                {/* Role Selector */}
                <div>
                  <label htmlFor="role-select" className="sr-only">
                    Select operator authorization role
                  </label>
                  <select
                    id="role-select"
                    value={actorRole}
                    onChange={(e) => setActorRole(e.target.value as UserRole)}
                    className="rounded-lg border border-navy-700 bg-navy-950 px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="pharmacist">Role: Pharmacist</option>
                    <option value="admin">Role: Supply Admin</option>
                    <option value="viewer">Role: Viewer (Read-Only)</option>
                  </select>
                </div>

                <button
                  type="button"
                  disabled={busy || !snapshot || actorRole === "viewer"}
                  onClick={() =>
                    void runMutation(
                      () => apiClient.simulateDay(actorRole),
                      "Advanced simulation by 1 day (FEFO consumption & batch aging applied)."
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-navy-700 bg-navy-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:border-sky-500/60 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <FastForward className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                  <span>Simulate +1 Day</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAssistantOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>AI Assistant</span>
                </button>
              </div>
            </div>
          </header>

          <main id="main-content" className="flex-1 space-y-6 p-5">
            {error && (
              <div
                role="alert"
                className="flex items-center justify-between rounded-xl border border-rose-500/60 bg-rose-950/80 px-4 py-3 text-sm text-rose-100"
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  className="text-xs font-semibold underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {statusBanner && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-between rounded-xl border border-emerald-500/50 bg-emerald-950/60 px-4 py-2.5 text-xs text-emerald-100"
              >
                <span>{statusBanner}</span>
                <button
                  type="button"
                  onClick={() => setStatusBanner(null)}
                  className="text-xs underline"
                >
                  Clear
                </button>
              </div>
            )}

            {loading || !snapshot ? (
              <div className="flex items-center gap-2 text-sm text-slate-300">
                <RefreshCw className="h-4 w-4 animate-spin text-sky-400" aria-hidden="true" />
                <span>Loading network intelligence...</span>
              </div>
            ) : (
              <>
                {/* Top KPI Strip */}
                <section aria-label="Key performance metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-navy-700 bg-navy-900/90 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-300">Total Medicines Tracked</span>
                      <Pill className="h-4 w-4 text-sky-400" aria-hidden="true" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-white">
                      {snapshot.kpis.total_medicines_tracked}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Across {snapshot.kpis.total_facilities} healthcare facilities
                    </p>
                  </div>

                  <div className="rounded-2xl border border-rose-500/40 bg-navy-900/90 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-300">At Risk of Stockout (&le;7d)</span>
                      <AlertTriangle className="h-4 w-4 text-rose-400" aria-hidden="true" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-rose-300">
                      {snapshot.kpis.at_risk_within_7_days}
                    </p>
                    <p className="mt-1 text-xs text-rose-200/80">
                      {snapshot.kpis.critical_within_4_days} critical (&le;4.5 days)
                    </p>
                  </div>

                  <div className="rounded-2xl border border-amber-500/40 bg-navy-900/90 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-300">Expiring Soon (&le;30d)</span>
                      <Clock className="h-4 w-4 text-amber-400" aria-hidden="true" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-amber-300">
                      {snapshot.kpis.expiring_soon_within_30_days} lots
                    </p>
                    <p className="mt-1 text-xs text-amber-200/80">
                      {snapshot.kpis.units_at_expiry_risk} units projected unused locally
                    </p>
                  </div>

                  <div className="rounded-2xl border border-emerald-500/40 bg-navy-900/90 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-300">Suggested Transfers</span>
                      <ArrowLeftRight className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-emerald-300">
                      {snapshot.kpis.suggested_transfers_count}
                    </p>
                    <p className="mt-1 text-xs text-emerald-200/80">
                      Est. ${snapshot.kpis.potential_savings_usd.toLocaleString()} wastage saved
                    </p>
                  </div>
                </section>

                {/* Tab Content */}
                {activeTab === "dashboard" && (
                  <div className="space-y-6">
                    <div className="grid gap-5 xl:grid-cols-12">
                      <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5 xl:col-span-6">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <h2 className="text-base font-semibold text-slate-100">
                            Predictive Stockout Forecast
                          </h2>
                          <label htmlFor="dash-pred-select" className="sr-only">
                            Select facility and medicine forecast
                          </label>
                          <select
                            id="dash-pred-select"
                            value={
                              featuredPrediction
                                ? `${featuredPrediction.facility_id}:${featuredPrediction.medicine_id}`
                                : selectedPredKey
                            }
                            onChange={(e) => {
                              setSelectedFacilityId(null);
                              setSelectedMedicineId(null);
                              setSelectedPredKey(e.target.value);
                            }}
                            className="rounded-lg border border-navy-700 bg-navy-950 px-2.5 py-1 text-xs text-slate-200"
                          >
                            {snapshot.predictions.slice(0, 10).map((p) => (
                              <option
                                key={`${p.facility_id}:${p.medicine_id}`}
                                value={`${p.facility_id}:${p.medicine_id}`}
                              >
                                {p.facility_name.split(" ")[1]} · {p.medicine_name} (
                                {p.days_until_stockout.toFixed(1)}d)
                              </option>
                            ))}
                          </select>
                        </div>
                        {featuredPrediction && <ForecastChart prediction={featuredPrediction} />}
                      </section>

                      <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5 xl:col-span-6">
                        <div className="mb-3 flex items-center justify-between">
                          <h2 className="text-base font-semibold text-slate-100">
                            Facility Inventory & Transfer Topology
                          </h2>
                          {selectedFacilityId && (
                            <button
                              type="button"
                              onClick={() => setSelectedFacilityId(null)}
                              className="text-xs text-sky-300 underline"
                            >
                              Clear filter
                            </button>
                          )}
                        </div>
                        <NetworkMap
                          facilities={snapshot.facilities}
                          predictions={snapshot.predictions}
                          transfers={snapshot.transfers}
                          selectedFacilityId={selectedFacilityId}
                          onSelectFacility={(id) =>
                            setSelectedFacilityId((prev) => (prev === id ? null : id))
                          }
                        />
                      </section>
                    </div>

                    {/* AI Recommendations Feed */}
                    <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5">
                      <div className="mb-4 flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-sky-400" aria-hidden="true" />
                        <h2 className="text-base font-semibold text-slate-100">
                          AI Recommendations & Priority Actions
                        </h2>
                      </div>
                      <div className="grid gap-4 md:grid-cols-3">
                        {/* Card 1: Prevent Stockout */}
                        {snapshot.predictions[0] && (
                          <article className="flex flex-col justify-between rounded-xl border border-rose-500/40 bg-navy-950/70 p-4">
                            <div className="space-y-2">
                              <RiskBadge level={snapshot.predictions[0].risk_level} compact />
                              <h3 className="text-sm font-semibold text-white">
                                Prevent Stockout: {snapshot.predictions[0].medicine_name}
                              </h3>
                              <p className="text-xs text-slate-300">
                                {snapshot.predictions[0].explanation}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTab("predictions")}
                              className="mt-4 w-full rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                            >
                              Inspect Forecast
                            </button>
                          </article>
                        )}

                        {/* Card 2: Redistribute */}
                        {snapshot.transfers[0] && (
                          <article className="flex flex-col justify-between rounded-xl border border-emerald-500/40 bg-navy-950/70 p-4">
                            <div className="space-y-2">
                              <span className="inline-block rounded-full border border-emerald-500/50 bg-emerald-950 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
                                REDISTRIBUTE ({snapshot.transfers[0].status})
                              </span>
                              <h3 className="text-sm font-semibold text-white">
                                Transfer {snapshot.transfers[0].quantity} units{" "}
                                {snapshot.transfers[0].from_facility_name.split(" (")[0]} →{" "}
                                {snapshot.transfers[0].to_facility_name.split(" (")[0]}
                              </h3>
                              <p className="text-xs text-slate-300">
                                {snapshot.transfers[0].rationale}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTab("redistribution")}
                              className="mt-4 w-full rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                            >
                              Review Transfer Plan
                            </button>
                          </article>
                        )}

                        {/* Card 3: Procurement */}
                        {snapshot.procurements[0] && (
                          <article className="flex flex-col justify-between rounded-xl border border-sky-500/40 bg-navy-950/70 p-4">
                            <div className="space-y-2">
                              <span className="inline-block rounded-full border border-sky-500/50 bg-sky-950 px-2 py-0.5 text-[11px] font-semibold text-sky-200">
                                PROCUREMENT ({snapshot.procurements[0].urgency})
                              </span>
                              <h3 className="text-sm font-semibold text-white">
                                Order {snapshot.procurements[0].recommended_order_qty} units of{" "}
                                {snapshot.procurements[0].medicine_name}
                              </h3>
                              <p className="text-xs text-slate-300">
                                {snapshot.procurements[0].rationale}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTab("procurement")}
                              className="mt-4 w-full rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                            >
                              Open Procurement Planner
                            </button>
                          </article>
                        )}
                      </div>
                    </section>
                  </div>
                )}

                {activeTab === "inventory" && (
                  <InventoryView
                    snapshot={snapshot}
                    actorRole={actorRole}
                    busy={busy}
                    onAddBatch={(payload) =>
                      runMutation(
                        () => apiClient.addBatch(payload, actorRole),
                        `Added batch ${payload.lot_number} (+${payload.quantity} units).`
                      )
                    }
                    onSimulateSpike={(payload) =>
                      runMutation(
                        () => apiClient.simulateSpike(payload, actorRole),
                        `Updated demand multiplier to ${payload.multiplier.toFixed(1)}x.`
                      )
                    }
                    onToggleFacilityOffline={(facId, isOffline) =>
                      runMutation(
                        () => apiClient.toggleFacilityStatus(facId, isOffline, actorRole),
                        `Updated facility operational status.`
                      )
                    }
                  />
                )}

                {activeTab === "predictions" && (
                  <PredictionsView
                    snapshot={snapshot}
                    selectedPredictionKey={selectedPredKey}
                    onSelectPredictionKey={setSelectedPredKey}
                  />
                )}

                {activeTab === "redistribution" && (
                  <RedistributionView
                    snapshot={snapshot}
                    actorRole={actorRole}
                    busy={busy}
                    onUpdateStatus={(trfId, status) =>
                      runMutation(
                        () => apiClient.updateTransferStatus(trfId, status, actorRole),
                        `Transfer ${trfId} updated to ${status}.`
                      )
                    }
                    onCreateCustomTransfer={(payload) =>
                      runMutation(
                        () =>
                          apiClient.createCustomTransfer({
                            ...payload,
                            actor_role: actorRole,
                          }),
                        "Created and validated custom transfer proposal."
                      )
                    }
                  />
                )}

                {activeTab === "procurement" && (
                  <ProcurementView
                    snapshot={snapshot}
                    actorRole={actorRole}
                    busy={busy}
                    onOrder={(recId) =>
                      runMutation(
                        () => apiClient.submitProcurement(recId, actorRole),
                        `Submitted purchase order ${recId}.`
                      )
                    }
                  />
                )}

                {activeTab === "audit" && <AuditView entries={snapshot.audit_log} />}
              </>
            )}
          </main>
        </div>
      </div>

      <AssistantPanel
        isOpen={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        activeTab={activeTab}
        selectedFacilityId={selectedFacilityId}
        selectedMedicineId={selectedMedicineId}
        actorRole={actorRole}
        onAction={handleAssistantAction}
      />
    </div>
  );
}

export default App;
