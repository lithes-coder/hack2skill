"""Curated multi-facility supply-chain scenarios for MedSupply AI.

Includes the exact Problem Statement reference scenario (Facilities A, B, C with
Medicines X, Y, Z) alongside realistic regional hospital networks.
"""

from __future__ import annotations

from dataclasses import dataclass

from app.models import Batch, ConsumptionSeries, Facility, Medicine, ScenarioId


@dataclass
class ScenarioSeed:
    """Initial state snapshot for a selectable scenario."""

    scenario_id: ScenarioId
    name: str
    description: str
    facilities: list[Facility]
    medicines: list[Medicine]
    batches: list[Batch]
    consumption: list[ConsumptionSeries]


def _flat_plus_noise(base: float, deltas: list[float]) -> list[float]:
    return [round(max(0.2, base + d), 2) for d in deltas]


def build_scenario(scenario_id: ScenarioId) -> ScenarioSeed:
    """Construct a fresh deep-copied seed for the requested scenario."""
    facilities = [
        Facility(
            id="fac-a",
            name="Facility A (Metro General)",
            short_code="FAC-A",
            region="Central Metro",
            facility_type="Tertiary Hospital",
            has_cold_chain=True,
            latitude=12.9716,
            longitude=77.5946,
            map_x=22.0,
            map_y=58.0,
        ),
        Facility(
            id="fac-b",
            name="Facility B (Northside Care)",
            short_code="FAC-B",
            region="North District",
            facility_type="Regional Hub",
            has_cold_chain=True,
            latitude=13.0358,
            longitude=77.5970,
            map_x=48.0,
            map_y=24.0,
        ),
        Facility(
            id="fac-c",
            name="Facility C (East Valley Clinic)",
            short_code="FAC-C",
            region="East Corridor",
            facility_type="Community Hospital",
            has_cold_chain=True,
            latitude=12.9698,
            longitude=77.7499,
            map_x=78.0,
            map_y=46.0,
        ),
        Facility(
            id="fac-d",
            name="Facility D (Southgate Trauma)",
            short_code="FAC-D",
            region="South Zone",
            facility_type="Trauma Center",
            has_cold_chain=True,
            latitude=12.9010,
            longitude=77.6100,
            map_x=52.0,
            map_y=78.0,
        ),
    ]

    medicines = [
        Medicine(
            id="med-x",
            name="Medicine X (Ceftriaxone 1g)",
            category="Critical Antibiotic",
            unit="vials",
            unit_cost_usd=18.5,
            lead_time_days=6,
            safety_days=7,
            target_coverage_days=18,
            requires_cold_chain=False,
            criticality_weight=2.4,
        ),
        Medicine(
            id="med-y",
            name="Medicine Y (Insulin Glargine)",
            category="Endocrine / Cold-Chain",
            unit="pens",
            unit_cost_usd=34.0,
            lead_time_days=5,
            safety_days=7,
            target_coverage_days=20,
            requires_cold_chain=True,
            criticality_weight=2.2,
        ),
        Medicine(
            id="med-z",
            name="Medicine Z (Amoxicillin 500mg)",
            category="Essential Oral",
            unit="packs",
            unit_cost_usd=9.0,
            lead_time_days=4,
            safety_days=6,
            target_coverage_days=21,
            requires_cold_chain=False,
            criticality_weight=1.5,
        ),
        Medicine(
            id="med-epi",
            name="Epinephrine 1mg/mL",
            category="Emergency / ICU",
            unit="ampoules",
            unit_cost_usd=24.0,
            lead_time_days=5,
            safety_days=8,
            target_coverage_days=21,
            requires_cold_chain=False,
            criticality_weight=2.8,
        ),
        Medicine(
            id="med-sal",
            name="Salbutamol Inhaler 100mcg",
            category="Respiratory",
            unit="inhalers",
            unit_cost_usd=14.0,
            lead_time_days=4,
            safety_days=7,
            target_coverage_days=21,
            requires_cold_chain=False,
            criticality_weight=1.7,
        ),
        Medicine(
            id="med-par",
            name="Paracetamol 1g IV",
            category="Analgesic / Antipyretic",
            unit="bottles",
            unit_cost_usd=6.5,
            lead_time_days=3,
            safety_days=6,
            target_coverage_days=21,
            requires_cold_chain=False,
            criticality_weight=1.2,
        ),
    ]

    if scenario_id == ScenarioId.PS_BENCHMARK:
        # Exact PS Reference Matrix:
        # Med X: A=5, B=100, C=20 (plus D=28)
        # Med Y: A=80, B=10, C=15 (plus D=22)
        # Med Z: A=20, B=15, C=120 (plus D=35)
        batches = [
            # Medicine X
            Batch(id="b-ax1", facility_id="fac-a", medicine_id="med-x", quantity=5, days_to_expiry=45, lot_number="CX-101"),
            Batch(id="b-bx1", facility_id="fac-b", medicine_id="med-x", quantity=40, days_to_expiry=16, lot_number="CX-204"),
            Batch(id="b-bx2", facility_id="fac-b", medicine_id="med-x", quantity=60, days_to_expiry=120, lot_number="CX-299"),
            Batch(id="b-cx1", facility_id="fac-c", medicine_id="med-x", quantity=20, days_to_expiry=85, lot_number="CX-310"),
            Batch(id="b-dx1", facility_id="fac-d", medicine_id="med-x", quantity=28, days_to_expiry=75, lot_number="CX-401"),
            # Medicine Y
            Batch(id="b-ay1", facility_id="fac-a", medicine_id="med-y", quantity=30, days_to_expiry=15, lot_number="IG-112"),
            Batch(id="b-ay2", facility_id="fac-a", medicine_id="med-y", quantity=50, days_to_expiry=95, lot_number="IG-180"),
            Batch(id="b-by1", facility_id="fac-b", medicine_id="med-y", quantity=10, days_to_expiry=60, lot_number="IG-210"),
            Batch(id="b-cy1", facility_id="fac-c", medicine_id="med-y", quantity=15, days_to_expiry=70, lot_number="IG-305"),
            Batch(id="b-dy1", facility_id="fac-d", medicine_id="med-y", quantity=22, days_to_expiry=55, lot_number="IG-410"),
            # Medicine Z
            Batch(id="b-az1", facility_id="fac-a", medicine_id="med-z", quantity=20, days_to_expiry=90, lot_number="AM-105"),
            Batch(id="b-bz1", facility_id="fac-b", medicine_id="med-z", quantity=15, days_to_expiry=65, lot_number="AM-211"),
            Batch(id="b-cz1", facility_id="fac-c", medicine_id="med-z", quantity=45, days_to_expiry=18, lot_number="AM-312"),
            Batch(id="b-cz2", facility_id="fac-c", medicine_id="med-z", quantity=75, days_to_expiry=140, lot_number="AM-388"),
            Batch(id="b-dz1", facility_id="fac-d", medicine_id="med-z", quantity=35, days_to_expiry=80, lot_number="AM-409"),
            # Epinephrine (network-wide low at A & D -> triggers Procurement Planner!)
            Batch(id="b-ae1", facility_id="fac-a", medicine_id="med-epi", quantity=6, days_to_expiry=110, lot_number="EP-101"),
            Batch(id="b-be1", facility_id="fac-b", medicine_id="med-epi", quantity=14, days_to_expiry=95, lot_number="EP-202"),
            Batch(id="b-ce1", facility_id="fac-c", medicine_id="med-epi", quantity=16, days_to_expiry=120, lot_number="EP-303"),
            Batch(id="b-de1", facility_id="fac-d", medicine_id="med-epi", quantity=8, days_to_expiry=105, lot_number="EP-404"),
            # Salbutamol
            Batch(id="b-as1", facility_id="fac-a", medicine_id="med-sal", quantity=42, days_to_expiry=140, lot_number="SB-101"),
            Batch(id="b-bs1", facility_id="fac-b", medicine_id="med-sal", quantity=38, days_to_expiry=135, lot_number="SB-202"),
            Batch(id="b-cs1", facility_id="fac-c", medicine_id="med-sal", quantity=50, days_to_expiry=160, lot_number="SB-303"),
            Batch(id="b-ds1", facility_id="fac-d", medicine_id="med-sal", quantity=12, days_to_expiry=90, lot_number="SB-404"),
            # Paracetamol IV
            Batch(id="b-ap1", facility_id="fac-a", medicine_id="med-par", quantity=95, days_to_expiry=180, lot_number="PR-101"),
            Batch(id="b-bp1", facility_id="fac-b", medicine_id="med-par", quantity=88, days_to_expiry=150, lot_number="PR-202"),
            Batch(id="b-cp1", facility_id="fac-c", medicine_id="med-par", quantity=72, days_to_expiry=130, lot_number="PR-303"),
            Batch(id="b-dp1", facility_id="fac-d", medicine_id="med-par", quantity=65, days_to_expiry=120, lot_number="PR-404"),
        ]
        consumption = [
            # Med X: Fac-A burns 1.25/day -> 5 / 1.25 = exactly 4.0 days!
            ConsumptionSeries(facility_id="fac-a", medicine_id="med-x", daily_history=[1.25] * 14),
            ConsumptionSeries(facility_id="fac-b", medicine_id="med-x", daily_history=[1.5] * 14),
            ConsumptionSeries(facility_id="fac-c", medicine_id="med-x", daily_history=[1.1] * 14),
            ConsumptionSeries(facility_id="fac-d", medicine_id="med-x", daily_history=[1.2] * 14),
            # Med Y: Fac-B (10 units, 2.0/day -> 5d) & Fac-C (15 units, 2.0/day -> 7.5d); Fac-A has 80 units!
            ConsumptionSeries(facility_id="fac-a", medicine_id="med-y", daily_history=[1.2] * 14),
            ConsumptionSeries(facility_id="fac-b", medicine_id="med-y", daily_history=[2.0] * 14),
            ConsumptionSeries(facility_id="fac-c", medicine_id="med-y", daily_history=[2.0] * 14),
            ConsumptionSeries(facility_id="fac-d", medicine_id="med-y", daily_history=[1.3] * 14),
            # Med Z: Fac-B (15 units, 2.5/day -> 6.0d); Fac-C has 120 units!
            ConsumptionSeries(facility_id="fac-a", medicine_id="med-z", daily_history=[1.4] * 14),
            ConsumptionSeries(facility_id="fac-b", medicine_id="med-z", daily_history=[2.5] * 14),
            ConsumptionSeries(facility_id="fac-c", medicine_id="med-z", daily_history=[1.6] * 14),
            ConsumptionSeries(facility_id="fac-d", medicine_id="med-z", daily_history=[1.5] * 14),
            # Epinephrine: tight everywhere -> procurement needed
            ConsumptionSeries(facility_id="fac-a", medicine_id="med-epi", daily_history=[1.6] * 14),
            ConsumptionSeries(facility_id="fac-b", medicine_id="med-epi", daily_history=[1.4] * 14),
            ConsumptionSeries(facility_id="fac-c", medicine_id="med-epi", daily_history=[1.5] * 14),
            ConsumptionSeries(facility_id="fac-d", medicine_id="med-epi", daily_history=[1.8] * 14),
            # Salbutamol
            ConsumptionSeries(facility_id="fac-a", medicine_id="med-sal", daily_history=[1.4] * 14),
            ConsumptionSeries(facility_id="fac-b", medicine_id="med-sal", daily_history=[1.3] * 14),
            ConsumptionSeries(facility_id="fac-c", medicine_id="med-sal", daily_history=[1.2] * 14),
            ConsumptionSeries(facility_id="fac-d", medicine_id="med-sal", daily_history=[2.1] * 14),
            # Paracetamol
            ConsumptionSeries(facility_id="fac-a", medicine_id="med-par", daily_history=[3.0] * 14),
            ConsumptionSeries(facility_id="fac-b", medicine_id="med-par", daily_history=[2.8] * 14),
            ConsumptionSeries(facility_id="fac-c", medicine_id="med-par", daily_history=[2.4] * 14),
            ConsumptionSeries(facility_id="fac-d", medicine_id="med-par", daily_history=[2.5] * 14),
        ]
        return ScenarioSeed(
            scenario_id=ScenarioId.PS_BENCHMARK,
            name="PS Reference Network (Facilities A, B, C & D)",
            description=(
                "Models the reference 3-facility matrix (X: 5/100/20, Y: 80/10/15, Z: 20/15/120) "
                "plus Southgate Trauma: Facility A faces a 4-day stockout of Medicine X while Facility B "
                "holds expiring surplus."
            ),
            facilities=facilities,
            medicines=medicines,
            batches=batches,
            consumption=consumption,
        )

    if scenario_id == ScenarioId.OUTBREAK_SURGE:
        surge_curve = [-0.4, -0.3, -0.2, -0.2, -0.1, 0.0, 0.1, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.5]
        batches = [
            Batch(id="b-ax1", facility_id="fac-a", medicine_id="med-x", quantity=14, days_to_expiry=60, lot_number="CX-501"),
            Batch(id="b-bx1", facility_id="fac-b", medicine_id="med-x", quantity=65, days_to_expiry=45, lot_number="CX-502"),
            Batch(id="b-cx1", facility_id="fac-c", medicine_id="med-x", quantity=85, days_to_expiry=20, lot_number="CX-503"),
            Batch(id="b-dx1", facility_id="fac-d", medicine_id="med-x", quantity=12, days_to_expiry=50, lot_number="CX-504"),
            Batch(id="b-as1", facility_id="fac-a", medicine_id="med-sal", quantity=11, days_to_expiry=75, lot_number="SB-501"),
            Batch(id="b-bs1", facility_id="fac-b", medicine_id="med-sal", quantity=95, days_to_expiry=22, lot_number="SB-502"),
            Batch(id="b-cs1", facility_id="fac-c", medicine_id="med-sal", quantity=30, days_to_expiry=80, lot_number="SB-503"),
            Batch(id="b-ds1", facility_id="fac-d", medicine_id="med-sal", quantity=9, days_to_expiry=65, lot_number="SB-504"),
            Batch(id="b-ap1", facility_id="fac-a", medicine_id="med-par", quantity=18, days_to_expiry=90, lot_number="PR-501"),
            Batch(id="b-bp1", facility_id="fac-b", medicine_id="med-par", quantity=22, days_to_expiry=90, lot_number="PR-502"),
            Batch(id="b-cp1", facility_id="fac-c", medicine_id="med-par", quantity=110, days_to_expiry=85, lot_number="PR-503"),
            Batch(id="b-dp1", facility_id="fac-d", medicine_id="med-par", quantity=16, days_to_expiry=95, lot_number="PR-504"),
        ]
        consumption = [
            ConsumptionSeries(facility_id="fac-a", medicine_id="med-x", daily_history=_flat_plus_noise(2.8, surge_curve)),
            ConsumptionSeries(facility_id="fac-b", medicine_id="med-x", daily_history=[1.6] * 14),
            ConsumptionSeries(facility_id="fac-c", medicine_id="med-x", daily_history=[1.4] * 14),
            ConsumptionSeries(facility_id="fac-d", medicine_id="med-x", daily_history=_flat_plus_noise(2.4, surge_curve)),
            ConsumptionSeries(facility_id="fac-a", medicine_id="med-sal", daily_history=_flat_plus_noise(2.6, surge_curve)),
            ConsumptionSeries(facility_id="fac-b", medicine_id="med-sal", daily_history=[1.3] * 14),
            ConsumptionSeries(facility_id="fac-c", medicine_id="med-sal", daily_history=[1.6] * 14),
            ConsumptionSeries(facility_id="fac-d", medicine_id="med-sal", daily_history=_flat_plus_noise(2.2, surge_curve)),
            ConsumptionSeries(facility_id="fac-a", medicine_id="med-par", daily_history=_flat_plus_noise(4.2, surge_curve)),
            ConsumptionSeries(facility_id="fac-b", medicine_id="med-par", daily_history=[3.5] * 14),
            ConsumptionSeries(facility_id="fac-c", medicine_id="med-par", daily_history=[2.1] * 14),
            ConsumptionSeries(facility_id="fac-d", medicine_id="med-par", daily_history=_flat_plus_noise(3.8, surge_curve)),
        ]
        return ScenarioSeed(
            scenario_id=ScenarioId.OUTBREAK_SURGE,
            name="Respiratory Outbreak Surge",
            description=(
                "Models an acute upward demand trend across Metro General and Southgate Trauma "
                "for antibiotics, inhalers, and IV antipyretics."
            ),
            facilities=facilities,
            medicines=[m for m in medicines if m.id in ("med-x", "med-sal", "med-par")],
            batches=batches,
            consumption=consumption,
        )

    # COLD_CHAIN_EXPIRY
    batches = [
        Batch(id="b-ay1", facility_id="fac-a", medicine_id="med-y", quantity=55, days_to_expiry=11, lot_number="IG-901"),
        Batch(id="b-ay2", facility_id="fac-a", medicine_id="med-y", quantity=40, days_to_expiry=90, lot_number="IG-902"),
        Batch(id="b-by1", facility_id="fac-b", medicine_id="med-y", quantity=8, days_to_expiry=45, lot_number="IG-903"),
        Batch(id="b-cy1", facility_id="fac-c", medicine_id="med-y", quantity=7, days_to_expiry=50, lot_number="IG-904"),
        Batch(id="b-dy1", facility_id="fac-d", medicine_id="med-y", quantity=6, days_to_expiry=40, lot_number="IG-905"),
        Batch(id="b-ae1", facility_id="fac-a", medicine_id="med-epi", quantity=12, days_to_expiry=80, lot_number="EP-901"),
        Batch(id="b-be1", facility_id="fac-b", medicine_id="med-epi", quantity=64, days_to_expiry=14, lot_number="EP-902"),
        Batch(id="b-ce1", facility_id="fac-c", medicine_id="med-epi", quantity=9, days_to_expiry=70, lot_number="EP-903"),
        Batch(id="b-de1", facility_id="fac-d", medicine_id="med-epi", quantity=5, days_to_expiry=60, lot_number="EP-904"),
    ]
    consumption = [
        ConsumptionSeries(facility_id="fac-a", medicine_id="med-y", daily_history=[1.6] * 14),
        ConsumptionSeries(facility_id="fac-b", medicine_id="med-y", daily_history=[2.4] * 14),
        ConsumptionSeries(facility_id="fac-c", medicine_id="med-y", daily_history=[2.1] * 14),
        ConsumptionSeries(facility_id="fac-d", medicine_id="med-y", daily_history=[1.8] * 14),
        ConsumptionSeries(facility_id="fac-a", medicine_id="med-epi", daily_history=[2.2] * 14),
        ConsumptionSeries(facility_id="fac-b", medicine_id="med-epi", daily_history=[1.5] * 14),
        ConsumptionSeries(facility_id="fac-c", medicine_id="med-epi", daily_history=[1.9] * 14),
        ConsumptionSeries(facility_id="fac-d", medicine_id="med-epi", daily_history=[2.0] * 14),
    ]
    return ScenarioSeed(
        scenario_id=ScenarioId.COLD_CHAIN_EXPIRY,
        name="Cold-Chain & Short-Expiry Crisis",
        description=(
            "Simulates high-value cold-chain insulin and emergency ampoules nearing expiration "
            "at hub hospitals while peripheral clinics run critically low."
        ),
        facilities=facilities,
        medicines=[m for m in medicines if m.id in ("med-y", "med-epi")],
        batches=batches,
        consumption=consumption,
    )
