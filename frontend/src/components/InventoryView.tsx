import { useState, type FormEvent } from "react";
import { Plus, Sliders, Wifi, WifiOff } from "lucide-react";
import type { DashboardSnapshot, UserRole } from "../types";
import { RiskBadge } from "./RiskBadge";

interface InventoryViewProps {
  snapshot: DashboardSnapshot;
  actorRole: UserRole;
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
  busy,
  onAddBatch,
  onSimulateSpike,
  onToggleFacilityOffline,
}: InventoryViewProps) {
  const isViewer = actorRole === "viewer";

  const [facFilter, setFacFilter] = useState<string>("all");
  const [medFilter, setMedFilter] = useState<string>("all");

  // Add Batch Form state
  const [newFac, setNewFac] = useState(snapshot.facilities[0]?.id ?? "fac-a");
  const [newMed, setNewMed] = useState(snapshot.medicines[0]?.id ?? "med-x");
  const [newQty, setNewQty] = useState(25);
  const [newExp, setNewExp] = useState(45);
  const [newLot, setNewLot] = useState("LOT-901");

  // Demand Spike Simulator state
  const [spikeFac, setSpikeFac] = useState(snapshot.facilities[0]?.id ?? "fac-a");
  const [spikeMed, setSpikeMed] = useState(snapshot.medicines[0]?.id ?? "med-x");
  const [spikeMult, setSpikeMult] = useState(1.5);

  const predLookup = Object.fromEntries(
    snapshot.predictions.map((p) => [`${p.facility_id}:${p.medicine_id}`, p])
  );
  const facLookup = Object.fromEntries(snapshot.facilities.map((f) => [f.id, f]));
  const medLookup = Object.fromEntries(snapshot.medicines.map((m) => [m.id, m]));
  const expLookup = Object.fromEntries(snapshot.expiry_risks.map((e) => [e.batch_id, e]));

  const filteredBatches = snapshot.batches.filter(
    (b) =>
      (facFilter === "all" || b.facility_id === facFilter) &&
      (medFilter === "all" || b.medicine_id === medFilter)
  );

  const handleBatchSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onAddBatch({
      facility_id: newFac,
      medicine_id: newMed,
      quantity: Number(newQty),
      days_to_expiry: Number(newExp),
      lot_number: newLot.trim(),
    });
  };

  const handleSpikeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSimulateSpike({
      facility_id: spikeFac,
      medicine_id: spikeMed,
      multiplier: Number(spikeMult),
    });
  };

  return (
    <div className="space-y-6">
      {/* Cross-Facility Inventory Matrix */}
      <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Cross-Facility Stock Matrix
            </h2>
            <p className="text-xs text-slate-300">
              Real-time stock levels and predicted Days of Supply (DoS) across every facility.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {snapshot.facilities.map((fac) => (
              <button
                key={fac.id}
                type="button"
                disabled={busy || isViewer}
                onClick={() => void onToggleFacilityOffline(fac.id, !fac.is_offline)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  fac.is_offline
                    ? "border-rose-500/60 bg-rose-950/70 text-rose-200"
                    : "border-navy-700 bg-navy-800 text-slate-200 hover:border-sky-500/60"
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {fac.is_offline ? (
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Wifi className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                )}
                <span>
                  {fac.short_code}: {fac.is_offline ? "Offline" : "Online"}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-navy-700 text-xs uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-4">Medicine</th>
                {snapshot.facilities.map((fac) => (
                  <th key={fac.id} className="px-3 py-2.5">
                    {fac.short_code}
                    <span className="block text-[10px] font-normal normal-case text-slate-400">
                      {fac.name.replace(/Facility [A-D] /, "")}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-800">
              {snapshot.medicines.map((med) => (
                <tr key={med.id} className="hover:bg-navy-800/40">
                  <td className="py-3 pr-4">
                    <p className="font-medium text-slate-100">{med.name}</p>
                    <p className="text-xs text-slate-400">
                      {med.category} · Lead {med.lead_time_days}d
                    </p>
                  </td>
                  {snapshot.facilities.map((fac) => {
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
                        <div className="flex flex-col gap-1">
                          <span className="font-semibold text-slate-100">
                            {pred.current_stock} {med.unit}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <RiskBadge level={pred.risk_level} compact />
                            <span className="text-xs text-slate-300">
                              {pred.days_until_stockout.toFixed(1)}d
                            </span>
                          </div>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Interactive Controls: Add Batch + Demand Spike Simulator */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5">
          <div className="mb-3 flex items-center gap-2">
            <Plus className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-100">Add Inventory Batch</h2>
          </div>
          <form onSubmit={(e) => void handleBatchSubmit(e)} className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="batch-fac" className="mb-1 block text-xs text-slate-300">
                Facility
              </label>
              <select
                id="batch-fac"
                value={newFac}
                onChange={(e) => setNewFac(e.target.value)}
                className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-sm text-slate-100"
              >
                {snapshot.facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="batch-med" className="mb-1 block text-xs text-slate-300">
                Medicine
              </label>
              <select
                id="batch-med"
                value={newMed}
                onChange={(e) => setNewMed(e.target.value)}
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
              <label htmlFor="batch-qty" className="mb-1 block text-xs text-slate-300">
                Quantity
              </label>
              <input
                id="batch-qty"
                type="number"
                min={1}
                max={10000}
                value={newQty}
                onChange={(e) => setNewQty(Number(e.target.value))}
                className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-sm text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="batch-exp" className="mb-1 block text-xs text-slate-300">
                Days to Expiry
              </label>
              <input
                id="batch-exp"
                type="number"
                min={1}
                max={1825}
                value={newExp}
                onChange={(e) => setNewExp(Number(e.target.value))}
                className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-sm text-slate-100"
              />
            </div>
            <div className="sm:col-span-2 flex items-end gap-3">
              <div className="flex-1">
                <label htmlFor="batch-lot" className="mb-1 block text-xs text-slate-300">
                  Lot Number
                </label>
                <input
                  id="batch-lot"
                  type="text"
                  required
                  value={newLot}
                  onChange={(e) => setNewLot(e.target.value)}
                  className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={busy || isViewer}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Add Batch
              </button>
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5">
          <div className="mb-3 flex items-center gap-2">
            <Sliders className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-100">Demand Surge Simulator</h2>
          </div>
          <form onSubmit={(e) => void handleSpikeSubmit(e)} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="spike-fac" className="mb-1 block text-xs text-slate-300">
                  Target Facility
                </label>
                <select
                  id="spike-fac"
                  value={spikeFac}
                  onChange={(e) => setSpikeFac(e.target.value)}
                  className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-sm text-slate-100"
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
                  Target Medicine
                </label>
                <select
                  id="spike-med"
                  value={spikeMed}
                  onChange={(e) => setSpikeMed(e.target.value)}
                  className="w-full rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-sm text-slate-100"
                >
                  {snapshot.medicines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-300">
                <label htmlFor="spike-mult">Demand Multiplier</label>
                <span className="font-semibold text-sky-300">{spikeMult.toFixed(1)}x</span>
              </div>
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
              disabled={busy || isViewer}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Apply Forecast Shock
            </button>
          </form>
        </section>
      </div>

      {/* Lot-Tracked Batch Table */}
      <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-100">Lot-Tracked Batches (FEFO)</h2>
          <div className="flex flex-wrap gap-2">
            <label htmlFor="filter-fac" className="sr-only">
              Filter batches by facility
            </label>
            <select
              id="filter-fac"
              value={facFilter}
              onChange={(e) => setFacFilter(e.target.value)}
              className="rounded-lg border border-navy-700 bg-navy-950 px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="all">All Facilities</option>
              {snapshot.facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.short_code}
                </option>
              ))}
            </select>
            <label htmlFor="filter-med" className="sr-only">
              Filter batches by medicine
            </label>
            <select
              id="filter-med"
              value={medFilter}
              onChange={(e) => setMedFilter(e.target.value)}
              className="rounded-lg border border-navy-700 bg-navy-950 px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="all">All Medicines</option>
              {snapshot.medicines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-navy-700 text-xs uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-3">Lot</th>
                <th className="py-2 pr-3">Facility</th>
                <th className="py-2 pr-3">Medicine</th>
                <th className="py-2 pr-3">Quantity</th>
                <th className="py-2 pr-3">Expires In</th>
                <th className="py-2">FEFO Wastage Risk</th>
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
                    <td className="py-2.5 pr-3 text-slate-200">
                      {facLookup[batch.facility_id]?.short_code}
                    </td>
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
                          {exp.units_at_risk} units at risk (${exp.estimated_loss_usd.toFixed(0)})
                        </span>
                      ) : (
                        <span className="text-xs text-emerald-300">Clears before expiry</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
