"""Predictive Stockout Intelligence engine.

Uses recency-weighted exponential moving average, linear demand trend slope,
and uncertainty bands to predict Days of Supply (DoS) and stockout risk
before stock runs out.
"""

from __future__ import annotations

import math

from app.models import (
    Batch,
    ConsumptionSeries,
    Facility,
    ForecastPoint,
    Medicine,
    RiskLevel,
    StockoutPrediction,
)


def compute_weighted_demand(series: ConsumptionSeries) -> tuple[float, float, float]:
    """Return (effective_daily_demand, trend_pct_per_day, std_dev)."""
    history = series.daily_history
    n = len(history)
    if n == 0:
        return 0.5 * series.demand_multiplier, 0.0, 0.2

    # Exponential recency weights so recent consumption spikes are captured quickly
    alpha = 0.22
    weights = [math.exp(alpha * idx) for idx in range(n)]
    weight_sum = sum(weights)
    weighted_mean = sum(val * w for val, w in zip(history, weights)) / weight_sum

    # Linear regression slope over the history window
    mean_x = (n - 1) / 2.0
    mean_y = sum(history) / n
    denom = sum((idx - mean_x) ** 2 for idx in range(n))
    slope = (
        sum((idx - mean_x) * (val - mean_y) for idx, val in enumerate(history)) / denom
        if denom > 0
        else 0.0
    )

    trend_pct = (slope / max(mean_y, 0.1)) * 100.0
    # Project 3 days forward trend conservatively (clamped to avoid runaway)
    projected_base = max(0.1, weighted_mean + max(-0.5, min(0.8, slope * 2.0)))
    effective_demand = round(projected_base * series.demand_multiplier, 2)

    variance = sum((val - mean_y) ** 2 for val in history) / max(1, n - 1)
    std_dev = round(math.sqrt(variance) * series.demand_multiplier, 2)
    return effective_demand, round(trend_pct, 2), std_dev


def classify_risk(days_until_stockout: float) -> RiskLevel:
    """Classify stockout urgency into deterministic tiers."""
    if days_until_stockout <= 4.5:
        return RiskLevel.CRITICAL
    if days_until_stockout <= 7.0:
        return RiskLevel.HIGH
    if days_until_stockout <= 14.0:
        return RiskLevel.MEDIUM
    return RiskLevel.SAFE


def build_forecast_curve(
    current_stock: int,
    daily_demand: float,
    std_dev: float,
    safety_stock: float,
    horizon_days: int = 14,
) -> list[ForecastPoint]:
    """Generate day-by-day projected depletion curve with confidence bounds."""
    curve: list[ForecastPoint] = []
    for day in range(horizon_days + 1):
        projected = max(0.0, round(current_stock - daily_demand * day, 2))
        spread = std_dev * math.sqrt(day) * 1.28
        lower = max(0.0, round(current_stock - (daily_demand * day + spread), 2))
        upper = max(0.0, round(current_stock - max(0.0, daily_demand * day - spread), 2))
        curve.append(
            ForecastPoint(
                day=day,
                projected_stock=projected,
                lower_bound=lower,
                upper_bound=upper,
                safety_stock=round(safety_stock, 2),
            )
        )
    return curve


def predict_stockouts(
    facilities: list[Facility],
    medicines: list[Medicine],
    batches: list[Batch],
    consumption: list[ConsumptionSeries],
) -> list[StockoutPrediction]:
    """Compute stockout predictions for every active facility-medicine pair."""
    fac_map = {f.id: f for f in facilities}
    med_map = {m.id: m for m in medicines}
    cons_map = {(c.facility_id, c.medicine_id): c for c in consumption}

    stock_totals: dict[tuple[str, str], int] = {}
    for batch in batches:
        key = (batch.facility_id, batch.medicine_id)
        stock_totals[key] = stock_totals.get(key, 0) + batch.quantity

    predictions: list[StockoutPrediction] = []
    for fac in facilities:
        for med in medicines:
            key = (fac.id, med.id)
            series = cons_map.get(key)
            if series is None:
                continue

            current_stock = stock_totals.get(key, 0)
            daily_demand, trend_pct, std_dev = compute_weighted_demand(series)
            safety_stock = round(daily_demand * med.safety_days, 1)
            days_until = (
                round(current_stock / daily_demand, 1) if daily_demand > 0 else 999.0
            )
            days_until = min(days_until, 999.0)
            risk_level = classify_risk(days_until)

            cv = std_dev / max(daily_demand, 0.1)
            confidence = round(max(0.68, min(0.97, 0.95 - cv * 0.25)), 2)

            if risk_level == RiskLevel.CRITICAL:
                explanation = (
                    f"{fac.short_code} holds {current_stock} {med.unit} against "
                    f"{daily_demand:.2f}/day consumption ({trend_pct:+.1f}%/d trend) — "
                    f"projected stockout in {days_until:.1f} days (below {med.safety_days}d safety buffer)."
                )
            elif risk_level == RiskLevel.HIGH:
                explanation = (
                    f"{fac.short_code} has {days_until:.1f} days of cover ({current_stock} {med.unit}); "
                    f"falls below safety stock ({safety_stock:.0f} {med.unit}) before {med.lead_time_days}d supplier lead time."
                )
            elif risk_level == RiskLevel.MEDIUM:
                explanation = (
                    f"{fac.short_code} holds {days_until:.1f} days of stock ({current_stock} {med.unit}); "
                    f"monitor consumption trend ({trend_pct:+.1f}%/d)."
                )
            else:
                explanation = (
                    f"Healthy buffer at {fac.short_code}: {current_stock} {med.unit} "
                    f"({days_until:.1f} days of supply at {daily_demand:.2f}/day)."
                )

            curve = build_forecast_curve(current_stock, daily_demand, std_dev, safety_stock)
            predictions.append(
                StockoutPrediction(
                    facility_id=fac.id,
                    facility_name=fac.name,
                    medicine_id=med.id,
                    medicine_name=med.name,
                    current_stock=current_stock,
                    effective_daily_demand=daily_demand,
                    trend_pct_per_day=trend_pct,
                    safety_stock=safety_stock,
                    days_until_stockout=days_until,
                    confidence=confidence,
                    risk_level=risk_level,
                    explanation=explanation,
                    forecast_curve=curve,
                )
            )

    predictions.sort(key=lambda p: (p.days_until_stockout, -med_map[p.medicine_id].criticality_weight))
    return predictions
