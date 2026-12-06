"""AI Decision Intelligence & Context-Aware Dynamic Assistant.

Provides deterministic explainability, what-if scenario modeling, and
user-context-aware decision guidance, optionally enriched via Gemini API
when GEMINI_API_KEY is configured.
"""

from __future__ import annotations

import re

import httpx

from app.config import get_settings
from app.models import (
    AssistantQueryRequest,
    AssistantResponse,
    AssistantSuggestedAction,
    DashboardSnapshot,
    RiskLevel,
    UserRole,
)


def _find_matching_facility(query_lower: str, snapshot: DashboardSnapshot, fallback_id: str | None):
    for fac in snapshot.facilities:
        if (
            fac.id.lower() in query_lower
            or fac.short_code.lower() in query_lower
            or fac.name.lower() in query_lower
        ):
            return fac
    if fallback_id:
        for fac in snapshot.facilities:
            if fac.id == fallback_id:
                return fac
    return None


def _find_matching_medicine(query_lower: str, snapshot: DashboardSnapshot, fallback_id: str | None):
    for med in snapshot.medicines:
        med_tokens = [med.id.lower(), med.name.lower(), med.name.split("(")[0].strip().lower()]
        if any(token in query_lower for token in med_tokens if token):
            return med
    if fallback_id:
        for med in snapshot.medicines:
            if med.id == fallback_id:
                return med
    return None


def _extract_spike_percent(query_lower: str) -> float | None:
    match = re.search(r"(\d{1,3})\s*%", query_lower)
    if match:
        pct = int(match.group(1))
        if 5 <= pct <= 300:
            return 1.0 + pct / 100.0
    if "double" in query_lower or "2x" in query_lower:
        return 2.0
    if "spike" in query_lower or "surge" in query_lower:
        return 1.4
    return None


def _try_gemini_polish(prompt: str, baseline_answer: str) -> str | None:
    """Optionally polish deterministic decision output with Gemini API if configured."""
    settings = get_settings()
    if not settings.gemini_api_key:
        return None
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        "gemini-2.5-flash:generateContent"
    )
    payload = {
        "contents": [
            {
                "parts": [
                    {
                        "text": (
                            "You are MedSupply AI, a concise clinical supply-chain decision assistant. "
                            "Rewrite the verified analysis below clearly in 2-3 sentences without changing any numbers.\n\n"
                            f"User query: {prompt}\nVerified facts: {baseline_answer}"
                        )
                    }
                ]
            }
        ],
        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 220},
    }
    try:
        with httpx.Client(timeout=4.0) as client:
            resp = client.post(
                url,
                params={"key": settings.gemini_api_key},
                json=payload,
            )
            if resp.status_code == 200:
                data = resp.json()
                text = (
                    data.get("candidates", [{}])[0]
                    .get("content", {})
                    .get("parts", [{}])[0]
                    .get("text", "")
                    .strip()
                )
                return text or None
    except Exception:
        return None
    return None


def answer_assistant_query(
    req: AssistantQueryRequest,
    snapshot: DashboardSnapshot,
) -> AssistantResponse:
    """Resolve user intent using live network state and UI context."""
    q = req.query.strip()
    ql = q.lower()
    ctx = req.context

    fac = _find_matching_facility(ql, snapshot, ctx.selected_facility_id)
    med = _find_matching_medicine(ql, snapshot, ctx.selected_medicine_id)
    spike_mult = _extract_spike_percent(ql)

    actions: list[AssistantSuggestedAction] = []
    bullets: list[str] = []
    impact: dict[str, str | float | int] | None = None

    # 1. What-if demand simulation intent
    if spike_mult is not None and any(
        kw in ql for kw in ("what if", "spike", "surge", "increase", "double", "demand", "simulat")
    ):
        target_pred = None
        for p in snapshot.predictions:
            if (fac is None or p.facility_id == fac.id) and (med is None or p.medicine_id == med.id):
                if target_pred is None or p.days_until_stockout < target_pred.days_until_stockout:
                    target_pred = p

        if target_pred is None and snapshot.predictions:
            target_pred = snapshot.predictions[0]

        if target_pred:
            new_demand = round(target_pred.effective_daily_demand * spike_mult, 2)
            new_days = round(target_pred.current_stock / max(new_demand, 0.1), 1)
            delta_days = round(new_days - target_pred.days_until_stockout, 1)
            pct_label = int(round((spike_mult - 1.0) * 100))

            answer = (
                f"What-If Impact ({pct_label:+d}% demand on {target_pred.medicine_name} at "
                f"{target_pred.facility_name}): Daily burn rises from {target_pred.effective_daily_demand:.2f} "
                f"to {new_demand:.2f} units/day, compressing coverage from {target_pred.days_until_stockout:.1f}d "
                f"to {new_days:.1f}d ({delta_days:+.1f} days)."
            )
            bullets = [
                f"Current stock: {target_pred.current_stock} units (Safety threshold: {target_pred.safety_stock:.0f}).",
                f"New projected stockout: {new_days:.1f} days — immediate redistribution or expedited procurement required."
                if new_days <= 4.5
                else f"New projected stockout: {new_days:.1f} days.",
            ]
            matching_trf = next(
                (
                    t
                    for t in snapshot.transfers
                    if t.to_facility_id == target_pred.facility_id
                    and t.medicine_id == target_pred.medicine_id
                ),
                None,
            )
            if matching_trf:
                bullets.append(
                    f"Recommended mitigation: Approve {matching_trf.id} (+{matching_trf.quantity} units from "
                    f"{matching_trf.from_facility_name}, {matching_trf.transit_hours}h transit)."
                )
            impact = {
                "before_days": target_pred.days_until_stockout,
                "after_days": new_days,
                "new_daily_demand": new_demand,
            }
            if ctx.actor_role == UserRole.ADMIN:
                actions.append(
                    AssistantSuggestedAction(
                        label=f"Apply +{pct_label}% spike in simulator",
                        action_type="simulate_spike",
                        payload={
                            "facility_id": target_pred.facility_id,
                            "medicine_id": target_pred.medicine_id,
                            "multiplier": round(spike_mult, 2),
                        },
                    )
                )
            if ctx.actor_role != UserRole.VIEWER:
                actions.append(
                    AssistantSuggestedAction(
                        label="Open Redistribution Plan",
                        action_type="navigate",
                        payload={"tab": "redistribution"},
                    )
                )

    # 2. Expiry & wastage inquiry
    elif any(kw in ql for kw in ("expir", "wast", "fefo", "spoil", "salvage", "save")):
        at_risk = [e for e in snapshot.expiry_risks if e.units_at_risk > 0]
        if med:
            med_specific = [e for e in at_risk if e.medicine_id == med.id]
            if med_specific:
                at_risk = med_specific

        total_units = sum(e.units_at_risk for e in at_risk)
        total_loss = round(sum(e.estimated_loss_usd for e in at_risk), 2)
        if at_risk:
            top = at_risk[0]
            answer = (
                f"Expiry Intelligence detects {total_units} units across {len(at_risk)} batch(es) "
                f"at risk of expiring unused (${total_loss:,.2f} potential wastage). Highest urgency: "
                f"{top.quantity} units of {top.medicine_name} (Lot {top.lot_number}) at {top.facility_name} "
                f"expiring in {top.days_to_expiry} days ({top.units_at_risk} units unconsumed locally)."
            )
            for item in at_risk[:3]:
                bullets.append(item.explanation)
            impact = {"units_at_risk": total_units, "potential_loss_usd": total_loss}
        else:
            answer = (
                "No medicine batches are currently projected to expire unused under FEFO consumption across "
                "your active network."
            )
            bullets.append("All short-dated lots are scheduled to clear before their expiration dates.")
        actions.append(
            AssistantSuggestedAction(
                label="Review Redistribution Salvage Plans",
                action_type="navigate",
                payload={"tab": "redistribution"},
            )
        )

    # 3. Transfer / why donor chosen / redistribution inquiry
    elif any(kw in ql for kw in ("transfer", "redistribut", "donor", "why facility", "instead of", "move")):
        candidates = snapshot.transfers
        if med:
            filtered = [t for t in candidates if t.medicine_id == med.id]
            if filtered:
                candidates = filtered
        if fac:
            filtered = [
                t for t in candidates if t.to_facility_id == fac.id or t.from_facility_id == fac.id
            ]
            if filtered:
                candidates = filtered

        if candidates:
            top = candidates[0]
            answer = (
                f"Top redistribution plan {top.id}: Move {top.quantity} units of {top.medicine_name} "
                f"(Lot {top.lot_number}) from {top.from_facility_name} to {top.to_facility_name}. "
                f"{top.rationale}"
            )
            bullets = list(top.constraints_checked)
            impact = {
                "transfer_qty": top.quantity,
                "days_before": top.recipient_days_before,
                "days_after": top.recipient_days_after,
                "savings_usd": top.estimated_savings_usd,
            }
        else:
            answer = "No active cross-facility transfers are currently required for the selected filter."
            bullets.append("Network stock balances are above redistribution thresholds.")
        if ctx.actor_role != UserRole.VIEWER:
            actions.append(
                AssistantSuggestedAction(
                    label="Approve / Manage Transfers",
                    action_type="navigate",
                    payload={"tab": "redistribution"},
                )
            )

    # 4. Procurement / supplier order inquiry
    elif any(kw in ql for kw in ("procure", "order", "buy", "purchase", "supplier", "lead time")):
        recs = snapshot.procurements
        if recs:
            top = recs[0]
            total_cost = round(sum(r.estimated_cost_usd for r in recs if not r.ordered), 2)
            answer = (
                f"Procurement Planner identifies {len(recs)} replenishment need(s) totaling "
                f"${total_cost:,.2f}. Highest urgency: {top.recommended_order_qty} units of "
                f"{top.medicine_name} for {top.facility_name} ({top.urgency.value}, "
                f"{top.lead_time_days}d supplier lead time)."
            )
            bullets = [r.rationale for r in recs[:3]]
            impact = {"open_recommendations": len(recs), "estimated_spend_usd": total_cost}
        else:
            answer = "All facilities remain above their lead-time Reorder Points after planned transfers."
            bullets.append("No emergency supplier orders are required right now.")
        if ctx.actor_role == UserRole.ADMIN:
            actions.append(
                AssistantSuggestedAction(
                    label="Open Procurement Planner",
                    action_type="navigate",
                    payload={"tab": "procurement"},
                )
            )

    # 5. Context-aware root-cause / general executive briefing
    else:
        critical = [p for p in snapshot.predictions if p.risk_level in (RiskLevel.CRITICAL, RiskLevel.HIGH)]
        if fac or med:
            focused = [
                p
                for p in snapshot.predictions
                if (fac is None or p.facility_id == fac.id)
                and (med is None or p.medicine_id == med.id)
            ]
            if focused:
                critical = sorted(focused, key=lambda p: p.days_until_stockout)

        if critical:
            top = critical[0]
            answer = (
                f"Context Briefing ({ctx.active_tab.title()} view): Most urgent risk is "
                f"{top.medicine_name} at {top.facility_name} — only {top.current_stock} units left "
                f"({top.days_until_stockout:.1f} days until stockout at {top.effective_daily_demand:.2f}/day). "
                f"Network currently shows {snapshot.kpis.at_risk_within_7_days} items at <7d stockout risk "
                f"and {snapshot.kpis.units_at_expiry_risk} units at expiry wastage risk."
            )
            bullets = [p.explanation for p in critical[:3]]
            impact = {
                "at_risk_7d": snapshot.kpis.at_risk_within_7_days,
                "suggested_transfers": snapshot.kpis.suggested_transfers_count,
                "potential_savings_usd": snapshot.kpis.potential_savings_usd,
            }
            actions.append(
                AssistantSuggestedAction(
                    label=f"Inspect {top.medicine_name.split('(')[0].strip()}",
                    action_type="filter_medicine",
                    payload={"medicine_id": top.medicine_id},
                )
            )
            actions.append(
                AssistantSuggestedAction(
                    label="View AI Predictions",
                    action_type="navigate",
                    payload={"tab": "predictions"},
                )
            )
        else:
            answer = "All tracked facilities and medicines are operating within safe inventory thresholds."
            bullets.append("Continue monitoring daily consumption and FEFO expiry windows.")

    polished = _try_gemini_polish(q, answer)
    return AssistantResponse(
        answer=polished if polished else answer,
        reasoning_bullets=bullets,
        impact_summary=impact,
        suggested_actions=actions,
        powered_by="Gemini + MedSupply Deterministic Engine"
        if polished
        else "MedSupply Deterministic Decision Engine",
    )
