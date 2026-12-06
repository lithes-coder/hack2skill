import { Check, ShoppingCart } from "lucide-react";
import type { DashboardSnapshot, ProcurementUrgency, UserRole } from "../types";

interface ProcurementViewProps {
  snapshot: DashboardSnapshot;
  actorRole: UserRole;
  busy: boolean;
  onOrder: (recId: string) => Promise<void>;
}

const URGENCY_BADGE: Record<ProcurementUrgency, string> = {
  IMMEDIATE: "border-rose-500/60 bg-rose-950/80 text-rose-200",
  SOON: "border-amber-500/60 bg-amber-950/80 text-amber-200",
  PLANNED: "border-sky-500/60 bg-sky-950/80 text-sky-200",
};

export function ProcurementView({
  snapshot,
  actorRole,
  busy,
  onOrder,
}: ProcurementViewProps) {
  const isViewer = actorRole === "viewer";

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-100">
          Intelligent Procurement Planner
        </h2>
        <p className="text-xs text-slate-300">
          Purchase recommendations are computed net of cross-facility transfers and supplier lead
          times to eliminate duplicate or late orders.
        </p>
      </div>

      {snapshot.procurements.length === 0 ? (
        <div className="rounded-2xl border border-navy-700 bg-navy-900/90 p-6 text-center text-sm text-slate-300">
          All facilities are above Reorder Points after scheduled transfers.
        </div>
      ) : (
        <div className="grid gap-4">
          {snapshot.procurements.map((rec) => (
            <article
              key={rec.id}
              className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-sky-300">{rec.id}</span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${URGENCY_BADGE[rec.urgency]}`}
                    >
                      {rec.urgency}
                    </span>
                    <span className="text-xs text-slate-400">
                      Lead time: {rec.lead_time_days} days
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-100">
                    Order {rec.recommended_order_qty} units of {rec.medicine_name}
                  </h3>
                  <p className="text-sm text-slate-200">
                    Destination: {rec.facility_name} · Est. Cost:{" "}
                    <strong>${rec.estimated_cost_usd.toLocaleString()}</strong>
                  </p>
                </div>

                {rec.ordered ? (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-950/80 px-3 py-1.5 text-xs font-semibold text-emerald-200">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>PO Submitted</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy || isViewer}
                    onClick={() => void onOrder(rec.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Submit Purchase Order</span>
                  </button>
                )}
              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-300">{rec.rationale}</p>

              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-navy-800 bg-navy-950/60 p-2.5 text-xs">
                  <span className="block text-slate-400">On Hand</span>
                  <strong className="text-slate-100">{rec.current_stock} units</strong>
                </div>
                <div className="rounded-lg border border-navy-800 bg-navy-950/60 p-2.5 text-xs">
                  <span className="block text-slate-400">Incoming Transfers</span>
                  <strong className="text-emerald-300">+{rec.net_incoming_transfers} units</strong>
                </div>
                <div className="rounded-lg border border-navy-800 bg-navy-950/60 p-2.5 text-xs">
                  <span className="block text-slate-400">Reorder Point</span>
                  <strong className="text-amber-300">{rec.reorder_point.toFixed(0)} units</strong>
                </div>
                <div className="rounded-lg border border-navy-800 bg-navy-950/60 p-2.5 text-xs">
                  <span className="block text-slate-400">Daily Demand</span>
                  <strong className="text-slate-100">
                    {rec.effective_daily_demand.toFixed(2)}/day
                  </strong>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
