import { useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, ShieldCheck, Truck, XCircle } from "lucide-react";
import type { DashboardSnapshot, TransferStatus, UserRole } from "../types";

interface RedistributionViewProps {
  snapshot: DashboardSnapshot;
  actorRole: UserRole;
  busy: boolean;
  onUpdateStatus: (
    transferId: string,
    status: "APPROVED" | "DISPATCHED" | "REJECTED"
  ) => Promise<void>;
  onCreateCustomTransfer: (payload: {
    from_facility_id: string;
    to_facility_id: string;
    medicine_id: string;
    quantity: number;
  }) => Promise<void>;
}

const STATUS_STYLE: Record<TransferStatus, string> = {
  PROPOSED: "border-sky-500/50 bg-sky-950/80 text-sky-200",
  APPROVED: "border-emerald-500/50 bg-emerald-950/80 text-emerald-200",
  DISPATCHED: "border-indigo-500/50 bg-indigo-950/80 text-indigo-200",
  REJECTED: "border-rose-500/50 bg-rose-950/80 text-rose-200",
};

export function RedistributionView({
  snapshot,
  actorRole,
  busy,
  onUpdateStatus,
  onCreateCustomTransfer,
}: RedistributionViewProps) {
  const isViewer = actorRole === "viewer";

  const [fromFac, setFromFac] = useState("fac-b");
  const [toFac, setToFac] = useState("fac-a");
  const [medId, setMedId] = useState(snapshot.medicines[0]?.id ?? "med-x");
  const [qty, setQty] = useState(10);

  const handleCustomSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onCreateCustomTransfer({
      from_facility_id: fromFac,
      to_facility_id: toFac,
      medicine_id: medId,
      quantity: Number(qty),
    });
  };

  return (
    <div className="space-y-6">
      {isViewer && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/50 bg-amber-950/60 px-4 py-3 text-xs text-amber-200"
        >
          Read-only <strong>Viewer</strong> role active. Switch role to{" "}
          <strong>Pharmacist</strong> or <strong>Admin</strong> in the header to approve, dispatch,
          or create transfers.
        </div>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              AI-Recommended Redistribution Proposals
            </h2>
            <p className="text-xs text-slate-300">
              Each proposal is verified against donor safety buffers, courier transit time, FEFO
              expiry windows, and cold-chain constraints.
            </p>
          </div>
          <span className="rounded-full border border-emerald-500/40 bg-emerald-950/70 px-3 py-1 text-xs font-semibold text-emerald-200">
            Total Wastage Prevented: ${snapshot.kpis.potential_savings_usd.toLocaleString()}
          </span>
        </div>

        {snapshot.transfers.length === 0 ? (
          <div className="rounded-2xl border border-navy-700 bg-navy-900/90 p-6 text-center text-sm text-slate-300">
            No cross-facility transfers required right now. All facilities are adequately stocked.
          </div>
        ) : (
          <div className="grid gap-4">
            {snapshot.transfers.map((trf) => (
              <article
                key={trf.id}
                className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-sky-300">{trf.id}</span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[trf.status]}`}
                      >
                        {trf.status}
                      </span>
                      {trf.salvaged_expiring_units > 0 && (
                        <span className="rounded-full border border-emerald-500/50 bg-emerald-950/80 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
                          Salvages {trf.salvaged_expiring_units} expiring units ($
                          {trf.estimated_savings_usd.toFixed(0)})
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-slate-100">
                      {trf.quantity} units of {trf.medicine_name}{" "}
                      <span className="font-mono text-xs text-slate-400">
                        (Lot {trf.lot_number})
                      </span>
                    </h3>
                    <p className="flex flex-wrap items-center gap-1.5 text-sm text-slate-200">
                      <span>{trf.from_facility_name}</span>
                      <ArrowRight className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                      <span>{trf.to_facility_name}</span>
                      <span className="text-xs text-slate-400">
                        ({trf.distance_km} km · ~{trf.transit_hours}h transit)
                      </span>
                    </p>
                  </div>

                  {/* Authorization Actions */}
                  <div className="flex flex-wrap gap-2">
                    {trf.status === "PROPOSED" && (
                      <>
                        <button
                          type="button"
                          disabled={busy || isViewer}
                          onClick={() => void onUpdateStatus(trf.id, "APPROVED")}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy || isViewer}
                          onClick={() => void onUpdateStatus(trf.id, "REJECTED")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/60 bg-rose-950/70 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/70 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reject</span>
                        </button>
                      </>
                    )}
                    {trf.status === "APPROVED" && (
                      <button
                        type="button"
                        disabled={busy || isViewer}
                        onClick={() => void onUpdateStatus(trf.id, "DISPATCHED")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Dispatch Now (Move Stock)</span>
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-300">{trf.rationale}</p>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-navy-800 bg-navy-950/60 p-3">
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Recipient Coverage Impact
                    </p>
                    <p className="text-sm text-slate-100">
                      <span className="text-rose-300">
                        {trf.recipient_days_before.toFixed(1)} days
                      </span>{" "}
                      →{" "}
                      <span className="font-semibold text-emerald-300">
                        {trf.recipient_days_after.toFixed(1)} days
                      </span>
                    </p>
                  </div>
                  <div className="rounded-xl border border-navy-800 bg-navy-950/60 p-3">
                    <p className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      <span>Constraints Verified</span>
                    </p>
                    <ul className="space-y-0.5 text-xs text-slate-300">
                      {trf.constraints_checked.map((c, idx) => (
                        <li key={idx}>✓ {c}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Manual Transfer Proposal Builder */}
      <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5">
        <h2 className="mb-1 text-base font-semibold text-slate-100">
          Create Manual Transfer Proposal
        </h2>
        <p className="mb-4 text-xs text-slate-300">
          Backend guardrails automatically enforce donor safety stock and cold-chain rules.
        </p>
        <form
          onSubmit={(e) => void handleCustomSubmit(e)}
          className="grid gap-3 sm:grid-cols-5 sm:items-end"
        >
          <div>
            <label htmlFor="trf-src" className="mb-1 block text-xs text-slate-300">
              From Donor
            </label>
            <select
              id="trf-src"
              value={fromFac}
              onChange={(e) => setFromFac(e.target.value)}
              className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-sm text-slate-100"
            >
              {snapshot.facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.short_code}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="trf-dst" className="mb-1 block text-xs text-slate-300">
              To Recipient
            </label>
            <select
              id="trf-dst"
              value={toFac}
              onChange={(e) => setToFac(e.target.value)}
              className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-sm text-slate-100"
            >
              {snapshot.facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.short_code}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="trf-med" className="mb-1 block text-xs text-slate-300">
              Medicine
            </label>
            <select
              id="trf-med"
              value={medId}
              onChange={(e) => setMedId(e.target.value)}
              className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-sm text-slate-100"
            >
              {snapshot.medicines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="trf-qty" className="mb-1 block text-xs text-slate-300">
              Quantity
            </label>
            <input
              id="trf-qty"
              type="number"
              min={1}
              max={5000}
              value={qty}
              onChange={(e) => setQty(Number(e.target.value))}
              className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <button
            type="submit"
            disabled={busy || isViewer}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Propose Transfer
          </button>
        </form>
      </section>
    </div>
  );
}
