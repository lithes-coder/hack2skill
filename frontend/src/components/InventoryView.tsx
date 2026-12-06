import { useState, type FormEvent } from "react";
import { Plus, Sliders, Wifi, WifiOff, X } from "lucide-react";
import type { DashboardSnapshot, UserRole } from "../types";
import { RiskBadge } from "./RiskBadge";

interface InventoryViewProps {
  snapshot: DashboardSnapshot;
  actorRole: UserRole;
  homeFacilityId: string;
  busy: boolean;
  onAddBatch: (payload: {
    facility_id: string;
    medicine_id: string;
    quantity: number;
    days_to_expiry: number;
    lot_number: string;
  }) => Promise<void>;
  onSimulateSpike: (payload: {
    facility_id: string;
    medicine_id: string;
    multiplier: number;
  }) => Promise<void>;
  onToggleFacilityOffline: (facilityId: string, isOffline: boolean) => Promise<void>;
}

export function InventoryView({
  snapshot,
  actorRole,
  homeFacilityId,
  busy,
  onAddBatch,
  onSimulateSpike,
  onToggleFacilityOffline,
}: InventoryViewProps) {
  const isAdmin = actorRole === "admin";
  const isPharmacist = actorRole === "pharmacist";

  const [subView, setSubView] = useState<"matrix" | "batches">("matrix");
  const [medSearch, setMedSearch] = useState("");
  const [activeModal, setActiveModal] = useState<"batch" | "spike" | null>(null);

  const [newFac, setNewFac] = useState(isPharmacist ? homeFacilityId : "fac-a");
  const [newMed, setNewMed] = useState(snapshot.medicines[0]?.id ?? "med-x");
  const [newQty, setNewQty] = useState(25);
  const [newExp, setNewExp] = useState(45);
  const [newLot, setNewLot] = useState("LOT-901");

  const [spikeFac, setSpikeFac] = useState("fac-a");
  const [spikeMed, setSpikeMed] = useState(snapshot.medicines[0]?.id ?? "med-x");
  const [spikeMult, setSpikeMult] = useState(1.5);

  const visibleFacilities = isPharmacist
    ? snapshot.facilities.filter((f) => f.id === homeFacilityId)
    : snapshot.facilities;

  const predLookup = Object.fromEntries(
    snapshot.predictions.map((p) => [`${p.facility_id}:${p.medicine_id}`, p])
  );
  const facLookup = Object.fromEntries(snapshot.facilities.map((f) => [f.id, f]));
  const medLookup = Object.fromEntries(snapshot.medicines.map((m) => [m.id, m]));
  const expLookup = Object.fromEntries(snapshot.expiry_risks.map((e) => [e.batch_id, e]));

  const query = medSearch.trim().toLowerCase();
  const filteredMeds = snapshot.medicines.filter(
    (m) =>
      !query ||
      m.name.toLowerCase().includes(query) ||
      m.category.toLowerCase().includes(query)
  );

  const filteredBatches = snapshot.batches.filter((b) => {
    if (isPharmacist && b.facility_id !== homeFacilityId) return false;
    if (!query) return true;
    const medName = medLookup[b.medicine_id]?.name.toLowerCase() ?? "";
    return medName.includes(query) || b.lot_number.toLowerCase().includes(query);
  });

  const handleBatchSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onAddBatch({
      facility_id: isPharmacist ? homeFacilityId : newFac,
      medicine_id: newMed,
      quantity: Number(newQty),
      days_to_expiry: Number(newExp),
      lot_number: newLot.trim(),
    });
    setActiveModal(null);
  };

  const handleSpikeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSimulateSpike({
      facility_id: spikeFac,
      medicine_id: spikeMed,
      multiplier: Number(spikeMult),
    });
    setActiveModal(null);
  };

  return (
    <div className="space-y-5">
      {/* Clean Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-navy-700 bg-navy-900/90 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-navy-700 bg-navy-950 p-1">
            <button
              type="button"
              onClick={() => setSubView("matrix")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                subView === "matrix"
                  ? "bg-sky-600 text-white"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Stock Overview
            </button>
            <button
              type="button"
              onClick={() => setSubView("batches")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                subView === "batches"
                  ? "bg-sky-600 text-white"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              FEFO Batches ({filteredBatches.length})
            </button>
          </div>

          <label htmlFor="inv-search" className="sr-only">
            Search medicines or lot numbers
          </label>
          <input
            id="inv-search"
            type="search"
            value={medSearch}
            onChange={(e) => setMedSearch(e.target.value)}
            placeholder="Filter medicine or lot..."
            className="w-52 rounded-xl border border-navy-700 bg-navy-950 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => setActiveModal(activeModal === "batch" ? null : "batch")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Batch</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setActiveModal(activeModal === "spike" ? null : "spike")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-navy-700 bg-navy-800 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:border-sky-500/60 disabled:opacity-50"
            >
              <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Demand Surge</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Add Batch Panel */}
      {activeModal === "batch" && (
        <section
          aria-label="Add Inventory Batch"
          className="rounded-2xl border border-emerald-500/40 bg-navy-900 p-5"
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Register New Medicine Batch</h2>
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Close Add Batch form"
              className="rounded-lg p-1 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <form onSubmit={(e) => void handleBatchSubmit(e)} className="grid gap-3 sm:grid-cols-5 sm:items-end">
            {!isPharmacist && (
              <div>
                <label htmlFor="batch-fac" className="mb-1 block text-xs text-slate-300">
                  Facility
                </label>
                <select
                  id="batch-fac"
                  value={newFac}
                  onChange={(e) => setNewFac(e.target.value)}
                  className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-xs text-slate-100"
                >
                  {snapshot.facilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.short_code}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="batch-med" className="mb-1 block text-xs text-slate-300">
                Medicine
              </label>
              <select
                id="batch-med"
                value={newMed}
                onChange={(e) => setNewMed(e.target.value)}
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
              <label htmlFor="batch-qty" className="mb-1 block text-xs text-slate-300">
                Qty
              </label>
              <input
                id="batch-qty"
                type="number"
                min={1}
                max={10000}
                value={newQty}
                onChange={(e) => setNewQty(Number(e.target.value))}
                className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-xs text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="batch-exp" className="mb-1 block text-xs text-slate-300">
                Expiry (Days)
              </label>
              <input
                id="batch-exp"
                type="number"
                min={1}
                max={1825}
                value={newExp}
                onChange={(e) => setNewExp(Number(e.target.value))}
                className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-xs text-slate-100"
              />
            </div>
            <div className="flex gap-2">
              <div className="flex-1">
                <label htmlFor="batch-lot" className="mb-1 block text-xs text-slate-300">
                  Lot #
                </label>
                <input
                  id="batch-lot"
                  type="text"
                  required
                  value={newLot}
                  onChange={(e) => setNewLot(e.target.value)}
                  className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-xs text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="self-end rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Save
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Collapsible Demand Surge Simulator (Admin Only) */}
      {isAdmin && activeModal === "spike" && (
        <section
          aria-label="Demand Surge Simulator"
          className="rounded-2xl border border-sky-500/40 bg-navy-900 p-5"
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">
              Simulate Demand Surge (Admin Resilience Test)
            </h2>
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Close Demand Surge simulator"
              className="rounded-lg p-1 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <form onSubmit={(e) => void handleSpikeSubmit(e)} className="grid gap-3 sm:grid-cols-4 sm:items-end">
            <div>
              <label htmlFor="spike-fac" className="mb-1 block text-xs text-slate-300">
                Facility
              </label>
              <select
                id="spike-fac"
                value={spikeFac}
                onChange={(e) => setSpikeFac(e.target.value)}
                className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-xs text-slate-100"
              >
                {snapshot.facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="spike-med" className="mb-1 block text-xs text-slate-300">
                Medicine
              </label>
              <select
                id="spike-med"
                value={spikeMed}
                onChange={(e) => setSpikeMed(e.target.value)}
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
              <label htmlFor="spike-mult" className="mb-1 block text-xs text-slate-300">
                Multiplier: <strong className="text-sky-300">{spikeMult.toFixed(1)}x</strong>
              </label>
              <input
                id="spike-mult"
                type="range"
                min={0.5}
                max={3.0}
                step={0.1}
                value={spikeMult}
                onChange={(e) => setSpikeMult(Number(e.target.value))}
                className="w-full accent-sky-400"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              Apply Shock
            </button>
          </form>
        </section>
      )}

      {/* Main Focused Data View */}
      {subView === "matrix" ? (
        <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                {isPharmacist ? "Facility Stock & Coverage" : "Network Stock Matrix"}
              </h2>
              <p className="text-xs text-slate-400">
                Current on-hand units and predicted Days of Supply.
              </p>
            </div>

            {isAdmin && (
              <div className="flex flex-wrap gap-2">
                {snapshot.facilities.map((fac) => (
                  <button
                    key={fac.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void onToggleFacilityOffline(fac.id, !fac.is_offline)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      fac.is_offline
                        ? "border-rose-500/60 bg-rose-950/70 text-rose-200"
                        : "border-navy-700 bg-navy-800 text-slate-200 hover:border-sky-500/60"
                    }`}
                  >
                    {fac.is_offline ? (
                      <WifiOff className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Wifi className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                    )}
                    <span>{fac.short_code}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-navy-700 text-xs uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 pr-4">Medicine</th>
                  {visibleFacilities.map((fac) => (
                    <th key={fac.id} className="px-3 py-2.5">
                      {fac.short_code}
                    </th>
                  ))}
                  {isPharmacist && <th className="px-3 py-2.5">Daily Burn</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-800">
                {filteredMeds.map((med) => (
                  <tr key={med.id} className="hover:bg-navy-800/40">
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-100">{med.name}</p>
                      <p className="text-xs text-slate-400">{med.category}</p>
                    </td>
                    {visibleFacilities.map((fac) => {
                      const pred = predLookup[`${fac.id}:${med.id}`];
                      if (!pred) {
                        return (
                          <td key={fac.id} className="px-3 py-3 text-slate-500">
                            —
                          </td>
                        );
                      }
                      return (
                        <td key={fac.id} className="px-3 py-3">
                          <div className="flex items-center gap-2.5">
                            <span className="font-semibold text-slate-100">
                              {pred.current_stock} {med.unit}
                            </span>
                            <RiskBadge level={pred.risk_level} compact />
                            <span className="text-xs text-slate-400">
                              {pred.days_until_stockout.toFixed(1)}d
                            </span>
                          </div>
                        </td>
                      );
                    })}
                    {isPharmacist && (
                      <td className="px-3 py-3 text-xs text-slate-300">
                        {predLookup[`${homeFacilityId}:${med.id}`]?.effective_daily_demand.toFixed(
                          2
                        ) ?? "—"}
                        /day
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5">
          <h2 className="mb-3 text-base font-semibold text-slate-100">
            Lot-Tracked Batches (FEFO Order)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-navy-700 text-xs uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3">Lot</th>
                  {!isPharmacist && <th className="py-2 pr-3">Facility</th>}
                  <th className="py-2 pr-3">Medicine</th>
                  <th className="py-2 pr-3">Quantity</th>
                  <th className="py-2 pr-3">Expires In</th>
                  <th className="py-2">FEFO Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-800">
                {filteredBatches.map((batch) => {
                  const exp = expLookup[batch.id];
                  return (
                    <tr key={batch.id} className="hover:bg-navy-800/40">
                      <td className="py-2.5 pr-3 font-mono text-xs text-sky-300">
                        {batch.lot_number}
                      </td>
                      {!isPharmacist && (
                        <td className="py-2.5 pr-3 text-slate-200">
                          {facLookup[batch.facility_id]?.short_code}
                        </td>
                      )}
                      <td className="py-2.5 pr-3 text-slate-100">
                        {medLookup[batch.medicine_id]?.name}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-100">
                        {batch.quantity}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">{batch.days_to_expiry}d</td>
                      <td className="py-2.5">
                        {exp && exp.units_at_risk > 0 ? (
                          <span className="rounded-full border border-amber-500/50 bg-amber-950/80 px-2 py-0.5 text-xs font-medium text-amber-200">
                            {exp.units_at_risk}u Expiry Risk
                          </span>
                        ) : (
                          <span className="text-xs text-emerald-300">Clears on time</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
