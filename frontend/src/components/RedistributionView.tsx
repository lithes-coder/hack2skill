import { useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Plus, ShieldCheck, Truck, X, XCircle } from "lucide-react";
import type { DashboardSnapshot, TransferStatus, UserRole } from "../types";

interface RedistributionViewProps {
  snapshot: DashboardSnapshot;
  actorRole: UserRole;
  homeFacilityId: string;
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
  homeFacilityId,
  busy,
  onUpdateStatus,
  onCreateCustomTransfer,
}: RedistributionViewProps) {
  const isPharmacist = actorRole === "pharmacist";
  const [showCustomForm, setShowCustomForm] = useState(false);

  const [fromFac, setFromFac] = useState("fac-b");
  const [toFac, setToFac] = useState(isPharmacist ? homeFacilityId : "fac-a");
  const [medId, setMedId] = useState(snapshot.medicines[0]?.id ?? "med-x");
  const [qty, setQty] = useState(10);

  const visibleTransfers = isPharmacist
    ? snapshot.transfers.filter(
        (t) => t.from_facility_id === homeFacilityId || t.to_facility_id === homeFacilityId
      )
    : snapshot.transfers;

  const handleCustomSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onCreateCustomTransfer({
      from_facility_id: fromFac,
      to_facility_id: toFac,
      medicine_id: medId,
      quantity: Number(qty),
    });
    setShowCustomForm(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-navy-700 bg-navy-900/90 p-4">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            {isPharmacist
              ? "Facility Transfer Queue (Incoming & Outgoing)"
              : "Smart Redistribution Queue"}
          </h2>
          <p className="text-xs text-slate-400">
            Constraint-checked donor-to-recipient transfers preserving safety buffers & shelf life.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="rounded-full border border-emerald-500/40 bg-emerald-950/70 px-3 py-1 text-xs font-semibold text-emerald-200">
            Savings: ${snapshot.kpis.potential_savings_usd.toLocaleString()}
          </span>
          <button
            type="button"
            onClick={() => setShowCustomForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Custom Transfer</span>
          </button>
        </div>
      </div>

      {showCustomForm && (
        <section className="rounded-2xl border border-sky-500/40 bg-navy-900 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Propose Custom Transfer</h3>
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              aria-label="Close custom transfer form"
              className="rounded-lg p-1 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <form onSubmit={(e) => void handleCustomSubmit(e)} className="grid gap-3 sm:grid-cols-5 sm:items-end">
            <div>
              <label htmlFor="trf-src" className="mb-1 block text-xs text-slate-300">
                From Donor
              </label>
              <select
                id="trf-src"
                value={fromFac}
                onChange={(e) => setFromFac(e.target.value)}
                className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-xs text-slate-100"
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
                className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-xs text-slate-100"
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
                className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-xs text-slate-100"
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
                className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-xs text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              Submit
            </button>
          </form>
        </section>
      )}

      {visibleTransfers.length === 0 ? (
        <div className="rounded-2xl border border-navy-700 bg-navy-900/90 p-6 text-center text-sm text-slate-300">
          No transfers pending for this view.
        </div>
      ) : (
        <div className="grid gap-4">
          {visibleTransfers.map((trf) => (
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
                        Saves {trf.salvaged_expiring_units} expiring units
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-semibold text-slate-100">
                    {trf.quantity} units · {trf.medicine_name}{" "}
                    <span className="font-mono text-xs text-slate-400">({trf.lot_number})</span>
                  </h3>
                  <p className="flex flex-wrap items-center gap-1.5 text-sm text-slate-200">
                    <span>{trf.from_facility_name}</span>
                    <ArrowRight className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    <span>{trf.to_facility_name}</span>
                    <span className="text-xs text-slate-400">
                      · {trf.transit_hours}h · Coverage:{" "}
                      <strong className="text-rose-300">{trf.recipient_days_before.toFixed(1)}d</strong>{" "}
                      →{" "}
                      <strong className="text-emerald-300">{trf.recipient_days_after.toFixed(1)}d</strong>
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {trf.status === "PROPOSED" && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onUpdateStatus(trf.id, "APPROVED")}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onUpdateStatus(trf.id, "REJECTED")}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/60 bg-rose-950/70 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/70 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </>
                  )}
                  {trf.status === "APPROVED" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onUpdateStatus(trf.id, "DISPATCHED")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                    >
                      <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Dispatch Now</span>
                    </button>
                  )}
                </div>
              </div>

              <details className="mt-3 text-xs text-slate-300">
                <summary className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-sky-300 hover:text-sky-200">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>View AI rationale & {trf.constraints_checked.length} verified guardrails</span>
                </summary>
                <div className="mt-2 space-y-1.5 rounded-xl border border-navy-800 bg-navy-950/60 p-3">
                  <p>{trf.rationale}</p>
                  <ul className="space-y-0.5 text-slate-400">
                    {trf.constraints_checked.map((c, idx) => (
                      <li key={idx}>✓ {c}</li>
                    ))}
                  </ul>
                </div>
              </details>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
