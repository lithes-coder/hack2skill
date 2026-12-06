"""Intelligent Procurement Planning engine.

Computes net inventory position after active/proposed transfers and pending
orders, evaluates Reorder Points (ROP) with supplier lead times, and outputs
explainable purchase order recommendations.
"""

from __future__ import annotations

import math

from app.models import (
    ConsumptionSeries,
    Medicine,
    ProcurementRecommendation,
    ProcurementUrgency,
    StockoutPrediction,
    TransferProposal,
    TransferStatus,
)


def generate_procurement_plan(
    medicines: list[Medicine],
    predictions: list[StockoutPrediction],
    consumption: list[ConsumptionSeries],
    transfers: list[TransferProposal],
    submitted_order_ids: set[str] | None = None,
) -> list[ProcurementRecommendation]:
    """Generate lead-time-aware purchase recommendations where transfers cannot cover demand."""
    med_map = {m.id: m for m in medicines}
    cons_map = {(c.facility_id, c.medicine_id): c for c in consumption}
    submitted = submitted_order_ids or set()

    incoming_transfers: dict[tuple[str, str], int] = {}
    outgoing_transfers: dict[tuple[str, str], int] = {}
    for trf in transfers:
        if trf.status in (TransferStatus.PROPOSED, TransferStatus.APPROVED, TransferStatus.DISPATCHED):
            incoming_transfers[(trf.to_facility_id, trf.medicine_id)] = (
                incoming_transfers.get((trf.to_facility_id, trf.medicine_id), 0)
                + trf.quantity
            )
            outgoing_transfers[(trf.from_facility_id, trf.medicine_id)] = (
                outgoing_transfers.get((trf.from_facility_id, trf.medicine_id), 0)
                + trf.quantity
            )

    recommendations: list[ProcurementRecommendation] = []
    for pred in predictions:
        med = med_map[pred.medicine_id]
        key = (pred.facility_id, pred.medicine_id)
        series = cons_map.get(key)
        pending_orders = series.pending_order_qty if series else 0

        net_in = incoming_transfers.get(key, 0)
        net_out = outgoing_transfers.get(key, 0)
        net_position = max(0, pred.current_stock + net_in - net_out + pending_orders)

        rec_id = f"PO-{pred.facility_id.upper()}-{med.id.upper()}"
        is_ordered = rec_id in submitted
        rop = round(pred.effective_daily_demand * med.lead_time_days + pred.safety_stock, 1)
        if net_position > rop and not is_ordered:
            continue

        target_stock = math.ceil(
            pred.effective_daily_demand * (med.target_coverage_days + med.lead_time_days)
        )
        base_position = max(0, pred.current_stock + net_in - net_out)
        raw_qty = max(10, target_stock - (base_position if is_ordered else net_position))
        # Round to sensible pack multiples of 5
        order_qty = pending_orders if is_ordered and pending_orders > 0 else int(math.ceil(raw_qty / 5.0) * 5)

        days_after_transfers = round(
            max(0, pred.current_stock + net_in - net_out)
            / max(pred.effective_daily_demand, 0.1),
            1,
        )

        if days_after_transfers <= med.lead_time_days:
            urgency = ProcurementUrgency.IMMEDIATE
        elif days_after_transfers <= med.lead_time_days + med.safety_days:
            urgency = ProcurementUrgency.SOON
        else:
            urgency = ProcurementUrgency.PLANNED

        cost = round(order_qty * med.unit_cost_usd, 2)
        rationale = (
            f"Net inventory ({net_position} {med.unit} after +{net_in}/-{net_out} transfers "
            f"& {pending_orders} pending) is below Reorder Point ({rop:.0f} {med.unit}). "
            f"With {med.lead_time_days}d supplier lead time and {pred.effective_daily_demand:.2f}/day "
            f"demand, ordering {order_qty} {med.unit} restores {med.target_coverage_days}d coverage."
        )

        recommendations.append(
            ProcurementRecommendation(
                id=rec_id,
                facility_id=pred.facility_id,
                facility_name=pred.facility_name,
                medicine_id=med.id,
                medicine_name=med.name,
                current_stock=pred.current_stock,
                net_incoming_transfers=net_in,
                pending_orders=pending_orders,
                effective_daily_demand=pred.effective_daily_demand,
                lead_time_days=med.lead_time_days,
                reorder_point=rop,
                recommended_order_qty=order_qty,
                estimated_cost_usd=cost,
                days_until_stockout_after_transfers=days_after_transfers,
                urgency=urgency,
                rationale=rationale,
                ordered=is_ordered,
            )
        )

    urgency_rank = {
        ProcurementUrgency.IMMEDIATE: 0,
        ProcurementUrgency.SOON: 1,
        ProcurementUrgency.PLANNED: 2,
    }
    recommendations.sort(key=lambda r: (urgency_rank[r.urgency], r.days_until_stockout_after_transfers))
    return recommendations
