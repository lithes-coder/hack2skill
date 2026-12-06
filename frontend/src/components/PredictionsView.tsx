import { Clock, TrendingDown } from "lucide-react";
import type { DashboardSnapshot } from "../types";
import { ForecastChart } from "./ForecastChart";
import { RiskBadge } from "./RiskBadge";

interface PredictionsViewProps {
  snapshot: DashboardSnapshot;
  selectedPredictionKey: string;
  onSelectPredictionKey: (key: string) => void;
}

export function PredictionsView({
  snapshot,
  selectedPredictionKey,
  onSelectPredictionKey,
}: PredictionsViewProps) {
  const activePrediction =
    snapshot.predictions.find(
      (p) => `${p.facility_id}:${p.medicine_id}` === selectedPredictionKey
    ) ?? snapshot.predictions[0];

  const atRiskExpiry = snapshot.expiry_risks.filter((e) => e.units_at_risk > 0);

  return (
    <div className="space-y-6">
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Risk Ranked Table */}
        <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5 lg:col-span-6">
          <div className="mb-3 flex items-center gap-2">
            <TrendingDown className="h-4 w-4 text-rose-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-100">
              Predictive Stockout Ranking
            </h2>
          </div>
          <p className="mb-3 text-xs text-slate-300">
            Select any row to inspect its 14-day depletion curve and confidence interval.
          </p>
          <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
            {snapshot.predictions.map((pred) => {
              const key = `${pred.facility_id}:${pred.medicine_id}`;
              const isSelected =
                activePrediction &&
                `${activePrediction.facility_id}:${activePrediction.medicine_id}` === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSelectPredictionKey(key)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                    isSelected
                      ? "border-sky-400 bg-navy-800"
                      : "border-navy-800 bg-navy-950/60 hover:border-navy-700"
                  }`}
                >
                  <div>
                    <p className="text-sm font-medium text-slate-100">{pred.medicine_name}</p>
                    <p className="text-xs text-slate-400">
                      {pred.facility_name} · {pred.current_stock} units ({pred.effective_daily_demand.toFixed(2)}/d)
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <RiskBadge level={pred.risk_level} compact />
                    <span className="text-xs font-semibold text-slate-200">
                      {pred.days_until_stockout.toFixed(1)} days left
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Selected Curve */}
        <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5 lg:col-span-6">
          <h2 className="mb-3 text-base font-semibold text-slate-100">
            Depletion Curve & Safety Buffer
          </h2>
          {activePrediction ? (
            <ForecastChart prediction={activePrediction} />
          ) : (
            <p className="text-sm text-slate-400">No prediction data available.</p>
          )}
        </section>
      </div>

      {/* Medicine Expiry Intelligence (FEFO) */}
      <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-100">
              Medicine Expiry Intelligence (FEFO Wastage Analysis)
            </h2>
          </div>
          <span className="text-xs font-medium text-amber-200">
            {atRiskExpiry.length} batch(es) with projected unused expiry
          </span>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {snapshot.expiry_risks.slice(0, 8).map((risk) => (
            <article
              key={risk.batch_id}
              className="rounded-xl border border-navy-800 bg-navy-950/60 p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-100">
                    {risk.medicine_name}{" "}
                    <span className="font-mono text-xs text-sky-300">({risk.lot_number})</span>
                  </p>
                  <p className="text-xs text-slate-400">
                    {risk.facility_name} · {risk.quantity} units · Expires in{" "}
                    {risk.days_to_expiry}d
                  </p>
                </div>
                {risk.units_at_risk > 0 ? (
                  <span className="rounded-full border border-rose-500/50 bg-rose-950/80 px-2 py-0.5 text-[11px] font-semibold text-rose-200">
                    {risk.units_at_risk}u Wastage Risk
                  </span>
                ) : (
                  <span className="rounded-full border border-emerald-500/50 bg-emerald-950/80 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
                    FEFO Safe
                  </span>
                )}
              </div>
              <p className="mt-2 text-xs text-slate-300">{risk.explanation}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
