import { useState } from "react";
import { Clock, TrendingDown } from "lucide-react";
import type { DashboardSnapshot, UserRole } from "../types";
import { ForecastChart } from "./ForecastChart";
import { RiskBadge } from "./RiskBadge";

interface PredictionsViewProps {
  snapshot: DashboardSnapshot;
  actorRole: UserRole;
  homeFacilityId: string;
  selectedPredictionKey: string;
  onSelectPredictionKey: (key: string) => void;
}

export function PredictionsView({
  snapshot,
  actorRole,
  homeFacilityId,
  selectedPredictionKey,
  onSelectPredictionKey,
}: PredictionsViewProps) {
  const [subTab, setSubTab] = useState<"stockout" | "expiry">("stockout");
  const isPharmacist = actorRole === "pharmacist";

  const scopedPredictions = isPharmacist
    ? snapshot.predictions.filter((p) => p.facility_id === homeFacilityId)
    : snapshot.predictions;

  const scopedExpiry = isPharmacist
    ? snapshot.expiry_risks.filter((e) => e.facility_id === homeFacilityId)
    : snapshot.expiry_risks;

  const activePrediction =
    scopedPredictions.find(
      (p) => `${p.facility_id}:${p.medicine_id}` === selectedPredictionKey
    ) ?? scopedPredictions[0];

  return (
    <div className="space-y-5">
      <div className="inline-flex rounded-xl border border-navy-700 bg-navy-900 p-1">
        <button
          type="button"
          onClick={() => setSubTab("stockout")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            subTab === "stockout"
              ? "bg-sky-600 text-white"
              : "text-slate-300 hover:text-white"
          }`}
        >
          <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Stockout Forecasts ({scopedPredictions.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("expiry")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            subTab === "expiry"
              ? "bg-sky-600 text-white"
              : "text-slate-300 hover:text-white"
          }`}
        >
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            FEFO Expiry Risks ({scopedExpiry.filter((e) => e.units_at_risk > 0).length} at risk)
          </span>
        </button>
      </div>

      {subTab === "stockout" ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5 lg:col-span-5">
            <h2 className="mb-3 text-base font-semibold text-slate-100">
              {isPharmacist ? "Facility Depletion Ranking" : "Network Depletion Ranking"}
            </h2>
            <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {scopedPredictions.map((pred) => {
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
                        {isPharmacist
                          ? `${pred.current_stock} units · ${pred.effective_daily_demand.toFixed(2)}/d`
                          : `${pred.facility_name} · ${pred.current_stock} units`}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <RiskBadge level={pred.risk_level} compact />
                      <span className="text-xs font-semibold text-slate-200">
                        {pred.days_until_stockout.toFixed(1)}d
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5 lg:col-span-7">
            <h2 className="mb-3 text-base font-semibold text-slate-100">
              14-Day Depletion Curve
            </h2>
            {activePrediction ? (
              <ForecastChart prediction={activePrediction} />
            ) : (
              <p className="text-sm text-slate-400">No prediction data available.</p>
            )}
          </section>
        </div>
      ) : (
        <section className="rounded-2xl border border-navy-700 bg-navy-900/90 p-5">
          <h2 className="mb-3 text-base font-semibold text-slate-100">
            Medicine Expiry Intelligence (FEFO)
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {scopedExpiry.map((risk) => (
              <article
                key={risk.batch_id}
                className="rounded-xl border border-navy-800 bg-navy-950/60 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-100">
                      {risk.medicine_name}{" "}
                      <span className="font-mono text-xs text-sky-300">({risk.lot_number})</span>
                    </p>
                    <p className="text-xs text-slate-400">
                      {risk.facility_name} · {risk.quantity} units · {risk.days_to_expiry}d left
                    </p>
                  </div>
                  {risk.units_at_risk > 0 ? (
                    <span className="rounded-full border border-rose-500/50 bg-rose-950/80 px-2.5 py-0.5 text-[11px] font-semibold text-rose-200">
                      {risk.units_at_risk}u At Risk (${risk.estimated_loss_usd.toFixed(0)})
                    </span>
                  ) : (
                    <span className="rounded-full border border-emerald-500/50 bg-emerald-950/80 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                      FEFO Safe
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs text-slate-300">{risk.explanation}</p>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
