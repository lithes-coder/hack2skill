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

interface RoleProfile {
  title: string;
  scopeSummary: string;
  tabs: { id: NavTab; label: string; Icon: typeof LayoutDashboard }[];
}

const ROLE_PROFILES: Record<UserRole, RoleProfile> = {
  pharmacist: {
    title: "Pharmacist · Facility Operations",
    scopeSummary:
      "Focused on your assigned facility's stock levels, local stockout alerts, batch intake, and incoming/outgoing transfers.",
    tabs: [
      { id: "dashboard", label: "Overview", Icon: LayoutDashboard },
      { id: "inventory", label: "My Inventory", Icon: Boxes },
      { id: "predictions", label: "Predictions", Icon: TrendingUp },
      { id: "redistribution", label: "Transfers", Icon: ArrowLeftRight },
    ],
  },
  admin: {
    title: "Supply Chain Admin · Network Command",
    scopeSummary:
      "Full 4-facility regional visibility, cross-hospital redistribution, supplier procurement orders, resilience simulations, and audit logs.",
    tabs: [
      { id: "dashboard", label: "Overview", Icon: LayoutDashboard },
      { id: "inventory", label: "Network Inventory", Icon: Boxes },
      { id: "predictions", label: "Predictions", Icon: TrendingUp },
      { id: "redistribution", label: "Redistribution", Icon: ArrowLeftRight },
      { id: "procurement", label: "Procurement", Icon: ShoppingCart },
      { id: "audit", label: "Audit Trail", Icon: ShieldCheck },
    ],
  },
  viewer: {
    title: "Viewer · Read-Only Auditor",
    scopeSummary:
      "Read-only executive briefing: inspect network stockout forecasts, transfer topology, and compliance audit history.",
    tabs: [
      { id: "dashboard", label: "Overview", Icon: LayoutDashboard },
      { id: "predictions", label: "Predictions", Icon: TrendingUp },
      { id: "audit", label: "Audit Trail", Icon: ShieldCheck },
    ],
  },
};

export function App() {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [actorRole, setActorRole] = useState<UserRole>("pharmacist");
  const [homeFacilityId, setHomeFacilityId] = useState<string>("fac-a");
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);
  const [selectedMedicineId, setSelectedMedicineId] = useState<string | null>(null);
  const [selectedPredKey, setSelectedPredKey] = useState<string>("fac-a:med-x");
  const [assistantOpen, setAssistantOpen] = useState<boolean>(false);

  const roleProfile = ROLE_PROFILES[actorRole];
  const isAdmin = actorRole === "admin";
  const isPharmacist = actorRole === "pharmacist";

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

  const handleRoleChange = (nextRole: UserRole) => {
    setActorRole(nextRole);
    const allowedTabs = ROLE_PROFILES[nextRole].tabs.map((t) => t.id);
    if (!allowedTabs.includes(activeTab)) {
      setActiveTab("dashboard");
    }
    setSelectedFacilityId(nextRole === "pharmacist" ? homeFacilityId : null);
    setStatusBanner(`Switched workspace to ${ROLE_PROFILES[nextRole].title}.`);
  };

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

  // Scope KPIs & top recommendations based on current Role
  const scopedView = useMemo(() => {
    if (!snapshot) return null;
    const predictions = isPharmacist
      ? snapshot.predictions.filter((p) => p.facility_id === homeFacilityId)
      : snapshot.predictions;
    const expiryRisks = isPharmacist
      ? snapshot.expiry_risks.filter((e) => e.facility_id === homeFacilityId)
      : snapshot.expiry_risks;
    const transfers = isPharmacist
      ? snapshot.transfers.filter(
          (t) => t.from_facility_id === homeFacilityId || t.to_facility_id === homeFacilityId
        )
      : snapshot.transfers;

    const atRisk7d = predictions.filter(
      (p) => p.risk_level === "CRITICAL" || p.risk_level === "HIGH"
    ).length;
    const critical4d = predictions.filter((p) => p.days_until_stockout <= 4.5).length;
    const expiringLots = expiryRisks.filter((e) => e.days_to_expiry <= 30 && e.quantity > 0).length;
    const unitsAtRisk = expiryRisks.reduce((sum, e) => sum + e.units_at_risk, 0);
    const activeTransfers = transfers.filter(
      (t) => t.status === "PROPOSED" || t.status === "APPROVED"
    );
    const savingsUsd = activeTransfers.reduce((sum, t) => sum + t.estimated_savings_usd, 0);

    return {
      predictions,
      transfers,
      atRisk7d,
      critical4d,
      expiringLots,
      unitsAtRisk,
      activeTransfersCount: activeTransfers.length,
      savingsUsd,
    };
  }, [snapshot, isPharmacist, homeFacilityId]);

  const featuredPrediction = useMemo(() => {
    if (!scopedView || scopedView.predictions.length === 0) return null;
    const facFilter = isPharmacist ? homeFacilityId : selectedFacilityId;
    if (facFilter || selectedMedicineId) {
      const match = scopedView.predictions.find(
        (p) =>
          (!facFilter || p.facility_id === facFilter) &&
          (!selectedMedicineId || p.medicine_id === selectedMedicineId)
      );
      if (match) return match;
    }
    return (
      scopedView.predictions.find(
        (p) => `${p.facility_id}:${p.medicine_id}` === selectedPredKey
      ) ?? scopedView.predictions[0]
    );
  }, [scopedView, isPharmacist, homeFacilityId, selectedFacilityId, selectedMedicineId, selectedPredKey]);

  const handleAssistantAction = (action: AssistantSuggestedAction) => {
    const allowedTabs = roleProfile.tabs.map((t) => t.id);
    if (action.action_type === "navigate") {
      const targetTab = action.payload.tab as NavTab;
      if (allowedTabs.includes(targetTab)) {
        setActiveTab(targetTab);
      }
    } else if (action.action_type === "filter_medicine") {
      setSelectedMedicineId(String(action.payload.medicine_id));
      setActiveTab("predictions");
    } else if (action.action_type === "simulate_spike" && isAdmin) {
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
        {/* Role-Adaptive Sidebar Navigation */}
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
            {roleProfile.tabs.map(({ id, label, Icon }) => {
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

          <div className="hidden border-t border-navy-800 p-4 lg:block">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
              {roleProfile.title}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              {roleProfile.scopeSummary}
            </p>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex flex-1 flex-col">
          <header className="border-b border-navy-800 bg-navy-900/70 px-6 py-4 backdrop-blur">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-bold text-white sm:text-xl">
                  Last-Mile Healthcare Supply Intelligence
                </h1>
                <p className="text-xs text-slate-400">
                  {snapshot
                    ? `${snapshot.scenario_name} · Day ${snapshot.simulation_day}`
                    : "Connecting to intelligence engine..."}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Role Switcher */}
                <div>
                  <label htmlFor="role-select" className="sr-only">
                    Select operator authorization role
                  </label>
                  <select
                    id="role-select"
                    value={actorRole}
                    onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                    className="rounded-xl border border-sky-500/40 bg-navy-950 px-3 py-1.5 text-xs font-medium text-sky-200"
                  >
                    <option value="pharmacist">Role: Pharmacist (Facility Ops)</option>
                    <option value="admin">Role: Supply Admin (Full Network)</option>
                    <option value="viewer">Role: Viewer (Read-Only Auditor)</option>
                  </select>
                </div>

                {/* Pharmacist Home Facility Selector */}
                {isPharmacist && snapshot && (
                  <div>
                    <label htmlFor="home-fac-select" className="sr-only">
                      Select assigned pharmacy facility
                    </label>
                    <select
                      id="home-fac-select"
                      value={homeFacilityId}
                      onChange={(e) => {
                        setHomeFacilityId(e.target.value);
                        setSelectedFacilityId(e.target.value);
                      }}
                      className="rounded-xl border border-navy-700 bg-navy-950 px-3 py-1.5 text-xs text-slate-100"
                    >
                      {snapshot.facilities.map((f) => (
                        <option key={f.id} value={f.id}>
                          Assigned: {f.short_code}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Admin-only Scenario & Clock Controls */}
                {isAdmin && (
                  <>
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
                            `Loaded scenario: ${e.target.options[e.target.selectedIndex].text}.`
                          )
                        }
                        className="rounded-xl border border-navy-700 bg-navy-950 px-3 py-1.5 text-xs text-slate-100"
                      >
                        <option value="ps_benchmark">PS Reference Network</option>
                        <option value="outbreak_surge">Outbreak Demand Surge</option>
                        <option value="cold_chain_expiry">Cold-Chain Expiry Crisis</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      disabled={busy || !snapshot}
                      onClick={() =>
                        void runMutation(
                          () => apiClient.simulateDay(actorRole),
                          "Simulated +1 day of FEFO consumption and batch aging."
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-navy-700 bg-navy-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:border-sky-500/60 disabled:opacity-50"
                    >
                      <FastForward className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                      <span>+1 Day</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setAssistantOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>AI Assistant</span>
                </button>
              </div>
            </div>
          </header>

          <main id="main-content" className="flex-1 space-y-6 p-6">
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
                className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-4 py-2.5 text-xs text-emerald-100"
              >
                <span>{statusBanner}</span>
                <button
                  type="button"
                  onClick={() => setStatusBanner(null)}
                  className="text-xs underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {loading || !snapshot || !scopedView ? (
              <div className="flex items-center gap-2 text-sm text-slate-300">
                <RefreshCw className="h-4 w-4 animate-spin text-sky-400" aria-hidden="true" />
                <span>Loading network intelligence...</span>
              </div>
            ) : (
              <>
                {activeTab === "dashboard" && (
                  <div className="space-y-6">
                    {/* Crisp 4-Card KPI Row */}
                    <section
                      aria-label="Key performance metrics"
                      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
                    >
                      <div className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>{isPharmacist ? "Facility Medicines" : "Medicines Tracked"}</span>
                          <Pill className="h-4 w-4 text-sky-400" aria-hidden="true" />
                        </div>
                        <p className="mt-2 text-2xl font-bold text-white">
                          {snapshot.kpis.total_medicines_tracked}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {isPharmacist
                            ? snapshot.facilities.find((f) => f.id === homeFacilityId)?.short_code
                            : `${snapshot.kpis.total_facilities} connected facilities`}
                        </p>
                      </div>

                      <div className="rounded-2xl border border-rose-500/40 bg-navy-900/90 p-5">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Stockout Risk (&le;7d)</span>
                          <AlertTriangle className="h-4 w-4 text-rose-400" aria-hidden="true" />
                        </div>
                        <p className="mt-2 text-2xl font-bold text-rose-300">
                          {scopedView.atRisk7d}
                        </p>
                        <p className="mt-1 text-xs text-rose-200/80">
                          {scopedView.critical4d} critical (&le;4.5d)
                        </p>
                      </div>

                      <div className="rounded-2xl border border-amber-500/40 bg-navy-900/90 p-5">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Expiring Soon (&le;30d)</span>
                          <Clock className="h-4 w-4 text-amber-400" aria-hidden="true" />
                        </div>
                        <p className="mt-2 text-2xl font-bold text-amber-300">
                          {scopedView.expiringLots} lots
                        </p>
                        <p className="mt-1 text-xs text-amber-200/80">
                          {scopedView.unitsAtRisk}u wastage risk
                        </p>
                      </div>

                      <div className="rounded-2xl border border-emerald-500/40 bg-navy-900/90 p-5">
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Active Transfers</span>
                          <ArrowLeftRight className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                        </div>
                        <p className="mt-2 text-2xl font-bold text-emerald-300">
                          {scopedView.activeTransfersCount}
                        </p>
                        <p className="mt-1 text-xs text-emerald-200/80">
                          ${scopedView.savingsUsd.toLocaleString()} wastage prevented
                        </p>
                      </div>
                    </section>

                    {/* Clean 2-Column Visuals */}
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
                            {scopedView.predictions.slice(0, 8).map((p) => (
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
                            Supply Network Topology
                          </h2>
                          {!isPharmacist && selectedFacilityId && (
                            <button
                              type="button"
                              onClick={() => setSelectedFacilityId(null)}
                              className="text-xs text-sky-300 underline"
                            >
                              Show all
                            </button>
                          )}
                        </div>
                        <NetworkMap
                          facilities={snapshot.facilities}
                          predictions={snapshot.predictions}
                          transfers={scopedView.transfers}
                          selectedFacilityId={isPharmacist ? homeFacilityId : selectedFacilityId}
                          onSelectFacility={(id) => {
                            if (isPharmacist) {
                              setHomeFacilityId(id);
                            } else {
                              setSelectedFacilityId((prev) => (prev === id ? null : id));
                            }
                          }}
                        />
                      </section>
                    </div>

                    {/* Concise Role-Relevant Priority Actions */}
                    <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5">
                      <div className="mb-3 flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-sky-400" aria-hidden="true" />
                        <h2 className="text-base font-semibold text-slate-100">
                          Recommended Next Actions
                        </h2>
                      </div>
                      <div className="grid gap-4 md:grid-cols-3">
                        {scopedView.predictions[0] && (
                          <article className="flex flex-col justify-between rounded-xl border border-rose-500/40 bg-navy-950/70 p-4">
                            <div className="space-y-1.5">
                              <RiskBadge level={scopedView.predictions[0].risk_level} compact />
                              <h3 className="text-sm font-semibold text-white">
                                {scopedView.predictions[0].medicine_name}
                              </h3>
                              <p className="text-xs text-slate-300">
                                {scopedView.predictions[0].facility_name}:{" "}
                                <strong>
                                  {scopedView.predictions[0].days_until_stockout.toFixed(1)} days
                                </strong>{" "}
                                left ({scopedView.predictions[0].current_stock} units).
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTab("predictions")}
                              className="mt-3 w-full rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                            >
                              Inspect Forecast
                            </button>
                          </article>
                        )}

                        {actorRole !== "viewer" && scopedView.transfers[0] && (
                          <article className="flex flex-col justify-between rounded-xl border border-emerald-500/40 bg-navy-950/70 p-4">
                            <div className="space-y-1.5">
                              <span className="inline-block rounded-full border border-emerald-500/50 bg-emerald-950 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
                                TRANSFER ({scopedView.transfers[0].status})
                              </span>
                              <h3 className="text-sm font-semibold text-white">
                                Move {scopedView.transfers[0].quantity}u{" "}
                                {scopedView.transfers[0].from_facility_name.split(" (")[0]} →{" "}
                                {scopedView.transfers[0].to_facility_name.split(" (")[0]}
                              </h3>
                              <p className="text-xs text-slate-300">
                                Extends coverage from{" "}
                                {scopedView.transfers[0].recipient_days_before.toFixed(1)}d to{" "}
                                {scopedView.transfers[0].recipient_days_after.toFixed(1)}d.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTab("redistribution")}
                              className="mt-3 w-full rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                            >
                              Review Transfer
                            </button>
                          </article>
                        )}

                        {isAdmin && snapshot.procurements[0] && (
                          <article className="flex flex-col justify-between rounded-xl border border-sky-500/40 bg-navy-950/70 p-4">
                            <div className="space-y-1.5">
                              <span className="inline-block rounded-full border border-sky-500/50 bg-sky-950 px-2 py-0.5 text-[11px] font-semibold text-sky-200">
                                PROCUREMENT ({snapshot.procurements[0].urgency})
                              </span>
                              <h3 className="text-sm font-semibold text-white">
                                Order {snapshot.procurements[0].recommended_order_qty}u{" "}
                                {snapshot.procurements[0].medicine_name}
                              </h3>
                              <p className="text-xs text-slate-300">
                                {snapshot.procurements[0].facility_name} · Lead{" "}
                                {snapshot.procurements[0].lead_time_days}d · $
                                {snapshot.procurements[0].estimated_cost_usd.toLocaleString()}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTab("procurement")}
                              className="mt-3 w-full rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                            >
                              Open Procurement
                            </button>
                          </article>
                        )}

                        {actorRole === "viewer" && (
                          <article className="flex flex-col justify-between rounded-xl border border-sky-500/40 bg-navy-950/70 p-4">
                            <div className="space-y-1.5">
                              <span className="inline-block rounded-full border border-sky-500/50 bg-sky-950 px-2 py-0.5 text-[11px] font-semibold text-sky-200">
                                GOVERNANCE AUDIT
                              </span>
                              <h3 className="text-sm font-semibold text-white">
                                {snapshot.audit_log.length} Recorded Decisions
                              </h3>
                              <p className="text-xs text-slate-300">
                                Inspect authorized transfer approvals, batch updates, and orders.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTab("audit")}
                              className="mt-3 w-full rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                            >
                              View Audit Trail
                            </button>
                          </article>
                        )}
                      </div>
                    </section>
                  </div>
                )}

                {activeTab === "inventory" && actorRole !== "viewer" && (
                  <InventoryView
                    snapshot={snapshot}
                    actorRole={actorRole}
                    homeFacilityId={homeFacilityId}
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
                    actorRole={actorRole}
                    homeFacilityId={homeFacilityId}
                    selectedPredictionKey={selectedPredKey}
                    onSelectPredictionKey={setSelectedPredKey}
                  />
                )}

                {activeTab === "redistribution" && actorRole !== "viewer" && (
                  <RedistributionView
                    snapshot={snapshot}
                    actorRole={actorRole}
                    homeFacilityId={homeFacilityId}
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

                {activeTab === "procurement" && isAdmin && (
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

                {activeTab === "audit" && (isAdmin || actorRole === "viewer") && (
                  <AuditView entries={snapshot.audit_log} />
                )}
              </>
            )}
          </main>
        </div>
      </div>

      <AssistantPanel
        isOpen={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        activeTab={activeTab}
        selectedFacilityId={isPharmacist ? homeFacilityId : selectedFacilityId}
        selectedMedicineId={selectedMedicineId}
        actorRole={actorRole}
        onAction={handleAssistantAction}
      />
    </div>
  );
}

export default App;
