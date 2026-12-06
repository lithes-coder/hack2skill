import type { Facility, StockoutPrediction, TransferProposal } from "../types";

interface NetworkMapProps {
  facilities: Facility[];
  predictions: StockoutPrediction[];
  transfers: TransferProposal[];
  selectedFacilityId: string | null;
  onSelectFacility: (facilityId: string) => void;
}

export function NetworkMap({
  facilities,
  predictions,
  transfers,
  selectedFacilityId,
  onSelectFacility,
}: NetworkMapProps) {
  const facStatus = (facId: string) => {
    const facPreds = predictions.filter((p) => p.facility_id === facId);
    const minDays = Math.min(...facPreds.map((p) => p.days_until_stockout), 999);
    const totalStock = facPreds.reduce((sum, p) => sum + p.current_stock, 0);
    const isSurplusDonor = transfers.some((t) => t.from_facility_id === facId);
    return { minDays, totalStock, isSurplusDonor };
  };

  const facLookup = Object.fromEntries(facilities.map((f) => [f.id, f]));
  const activeTransfers = transfers.filter((t) => t.status !== "REJECTED");

  return (
    <div className="space-y-3">
      <div className="relative rounded-xl border border-navy-700/80 bg-navy-950/80 p-3">
        <svg
          viewBox="0 0 400 230"
          className="h-56 w-full"
          role="img"
          aria-label="Regional healthcare facility inventory and redistribution network map"
        >
          <defs>
            <marker
              id="transfer-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
            </marker>
          </defs>

          {/* Subtle grid backdrop */}
          {[40, 80, 120, 160, 200].map((y) => (
            <line key={`h-${y}`} x1={0} y1={y} x2={400} y2={y} stroke="#10203a" strokeWidth={1} />
          ))}
          {[60, 140, 220, 300, 380].map((x) => (
            <line key={`v-${x}`} x1={x} y1={0} x2={x} y2={230} stroke="#10203a" strokeWidth={1} />
          ))}

          {/* Transfer arcs */}
          {activeTransfers.slice(0, 6).map((trf, idx) => {
            const src = facLookup[trf.from_facility_id];
            const dst = facLookup[trf.to_facility_id];
            if (!src || !dst) return null;
            const x1 = src.map_x * 3.6 + 20;
            const y1 = src.map_y * 2.0 + 15;
            const x2 = dst.map_x * 3.6 + 20;
            const y2 = dst.map_y * 2.0 + 15;
            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2 - (idx % 2 === 0 ? 18 : -18);

            return (
              <g key={trf.id}>
                <path
                  d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
                  fill="none"
                  stroke={trf.status === "APPROVED" ? "#38bdf8" : "#34d399"}
                  strokeWidth={2}
                  strokeDasharray={trf.status === "PROPOSED" ? "5 4" : undefined}
                  markerEnd="url(#transfer-arrow)"
                  opacity={0.85}
                />
                <rect
                  x={mx - 24}
                  y={my - 9}
                  width={48}
                  height={16}
                  rx={8}
                  fill="#064e3b"
                  stroke="#34d399"
                  strokeWidth={0.8}
                />
                <text
                  x={mx}
                  y={my + 2.5}
                  textAnchor="middle"
                  className="fill-emerald-100 text-[9px] font-semibold"
                >
                  +{trf.quantity}u
                </text>
              </g>
            );
          })}

          {/* Facility nodes */}
          {facilities.map((fac) => {
            const cx = fac.map_x * 3.6 + 20;
            const cy = fac.map_y * 2.0 + 15;
            const st = facStatus(fac.id);
            const isSelected = selectedFacilityId === fac.id;
            const color = fac.is_offline
              ? "#64748b"
              : st.minDays <= 4.5
                ? "#fb7185"
                : st.minDays <= 7
                  ? "#fbbf24"
                  : "#34d399";

            return (
              <g
                key={fac.id}
                onClick={() => onSelectFacility(fac.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectFacility(fac.id);
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Select ${fac.name}: ${st.totalStock} total units, minimum ${st.minDays.toFixed(1)} days supply`}
                className="cursor-pointer focus:outline-none"
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 22 : 18}
                  fill="#0b1629"
                  stroke={color}
                  strokeWidth={isSelected ? 3 : 2}
                />
                <circle cx={cx} cy={cy} r={8} fill={color} opacity={0.9} />
                <text
                  x={cx}
                  y={cy - 24}
                  textAnchor="middle"
                  className="fill-slate-100 text-[11px] font-bold"
                >
                  {fac.short_code}
                </text>
                <text
                  x={cx}
                  y={cy + 31}
                  textAnchor="middle"
                  className="fill-slate-300 text-[9.5px]"
                >
                  {fac.is_offline
                    ? "OFFLINE"
                    : st.minDays <= 7
                      ? `Risk: ${st.minDays.toFixed(1)}d`
                      : st.isSurplusDonor
                        ? `Donor (${st.totalStock}u)`
                        : `${st.totalStock}u`}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400" aria-hidden="true" />
          Critical (&lt;4.5d)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" aria-hidden="true" />
          High Risk (&lt;7d)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" aria-hidden="true" />
          Surplus / Safe Donor
        </span>
        <span className="text-slate-400">Click any facility node to filter</span>
      </div>
    </div>
  );
}
