import { useState } from "react";
import type { StockoutPrediction } from "../types";
import { RiskBadge } from "./RiskBadge";

interface ForecastChartProps {
  prediction: StockoutPrediction;
}

export function ForecastChart({ prediction }: ForecastChartProps) {
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const points = prediction.forecast_curve;

  const width = 560;
  const height = 220;
  const padLeft = 44;
  const padRight = 20;
  const padTop = 24;
  const padBottom = 34;

  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxStock = Math.max(
    10,
    ...points.map((p) => Math.max(p.upper_bound, p.safety_stock)),
    prediction.current_stock
  );

  const xForDay = (day: number) => padLeft + (day / 14) * chartW;
  const yForVal = (val: number) => padTop + chartH - (val / maxStock) * chartH;

  const mainLine = points
    .map((p, idx) => `${idx === 0 ? "M" : "L"}${xForDay(p.day).toFixed(1)},${yForVal(p.projected_stock).toFixed(1)}`)
    .join(" ");

  const bandPath = [
    ...points.map((p, idx) => `${idx === 0 ? "M" : "L"}${xForDay(p.day).toFixed(1)},${yForVal(p.upper_bound).toFixed(1)}`),
    ...[...points]
      .reverse()
      .map((p) => `L${xForDay(p.day).toFixed(1)},${yForVal(p.lower_bound).toFixed(1)}`),
    "Z",
  ].join(" ");

  const safetyY = yForVal(prediction.safety_stock);
  const zeroCrossDay = Math.min(14, prediction.days_until_stockout);
  const stockoutX = xForDay(zeroCrossDay);

  const activePoint =
    hoveredDay !== null ? points.find((p) => p.day === hoveredDay) ?? points[0] : points[0];

  const strokeColor =
    prediction.risk_level === "CRITICAL"
      ? "#fb7185"
      : prediction.risk_level === "HIGH"
        ? "#fbbf24"
        : "#38bdf8";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-slate-100">
            {prediction.medicine_name} — {prediction.facility_name}
          </p>
          <p className="text-xs text-slate-300">
            Burn rate {prediction.effective_daily_demand.toFixed(2)}/day · Confidence{" "}
            {Math.round(prediction.confidence * 100)}%
          </p>
        </div>
        <RiskBadge level={prediction.risk_level} />
      </div>

      <div className="relative rounded-xl border border-navy-700/80 bg-navy-950/70 p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-52 w-full"
          role="img"
          aria-label={`14-day stockout depletion forecast for ${prediction.medicine_name} at ${prediction.facility_name}. Projected stockout in ${prediction.days_until_stockout} days.`}
        >
          {/* Horizontal grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const val = Math.round(maxStock * ratio);
            const y = yForVal(val);
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#1e3252"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px]"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {/* Confidence interval band */}
          <path d={bandPath} fill={strokeColor} fillOpacity={0.14} />

          {/* Safety stock threshold */}
          {prediction.safety_stock <= maxStock && (
            <g>
              <line
                x1={padLeft}
                y1={safetyY}
                x2={width - padRight}
                y2={safetyY}
                stroke="#f59e0b"
                strokeWidth={1.25}
                strokeDasharray="6 4"
              />
              <text
                x={width - padRight - 4}
                y={Math.max(padTop + 10, safetyY - 5)}
                textAnchor="end"
                className="fill-amber-300 text-[10px] font-medium"
              >
                Safety Stock ({prediction.safety_stock.toFixed(0)})
              </text>
            </g>
          )}

          {/* Main forecast line */}
          <path d={mainLine} fill="none" stroke={strokeColor} strokeWidth={2.75} />

          {/* Stockout marker if within 14d */}
          {prediction.days_until_stockout <= 14 && (
            <g>
              <circle
                cx={stockoutX}
                cy={yForVal(0)}
                r={5}
                fill="#fb7185"
                stroke="#fff1f2"
                strokeWidth={1.5}
              />
              <rect
                x={Math.min(width - 142, Math.max(padLeft, stockoutX - 58))}
                y={yForVal(0) - 34}
                width={124}
                height={24}
                rx={6}
                fill="#881337"
                stroke="#fb7185"
              />
              <text
                x={Math.min(width - 80, Math.max(padLeft + 62, stockoutX + 4))}
                y={yForVal(0) - 18}
                textAnchor="middle"
                className="fill-rose-100 text-[10px] font-semibold"
              >
                Stockout in {prediction.days_until_stockout.toFixed(1)}d
              </text>
            </g>
          )}

          {/* Day labels & interactive hover targets */}
          {points.map((pt) => {
            const x = xForDay(pt.day);
            const y = yForVal(pt.projected_stock);
            const isSelected = hoveredDay === pt.day;
            return (
              <g key={pt.day}>
                {pt.day % 2 === 0 && (
                  <text
                    x={x}
                    y={height - 10}
                    textAnchor="middle"
                    className="fill-slate-400 text-[10px]"
                  >
                    {pt.day === 0 ? "Today" : `+${pt.day}d`}
                  </text>
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={isSelected ? 5 : 3}
                  fill={isSelected ? "#f8fafc" : strokeColor}
                  className="cursor-pointer"
                />
                <rect
                  x={x - chartW / 30}
                  y={padTop}
                  width={chartW / 15}
                  height={chartH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredDay(pt.day)}
                  onMouseLeave={() => setHoveredDay(null)}
                />
              </g>
            );
          })}
        </svg>

        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-navy-800 px-2 pt-2 text-xs text-slate-300">
          <span>
            {hoveredDay === null ? "Today" : `Day +${activePoint.day}`}:{" "}
            <strong className="text-slate-100">{activePoint.projected_stock.toFixed(1)} units</strong>{" "}
            (range {activePoint.lower_bound.toFixed(0)}–{activePoint.upper_bound.toFixed(0)})
          </span>
          <span className="text-slate-400">Hover chart points to inspect daily projection</span>
        </div>
      </div>

      <p className="rounded-lg border border-navy-700/70 bg-navy-900/70 px-3 py-2 text-xs text-slate-200">
        {prediction.explanation}
      </p>
    </div>
  );
}
