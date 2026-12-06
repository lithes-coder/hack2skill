# MedSupply AI — Healthcare Supply Chain Intelligence Platform

Preventing essential medicine stockouts and expiry wastage before they happen through predictive analytics, FEFO batch intelligence, constraint-aware redistribution, and lead-time procurement planning.

---

## Problem Statement Alignment

| Core Feature | Implementation |
|---|---|
| **1. Predictive Stockout Intelligence** | `backend/app/engines/forecasting.py` — Exponential recency-weighted demand + linear trend slope + confidence bands + Days of Supply (DoS). Accurately flags the reference **4.0-day Medicine X stockout at Facility A**. |
| **2. Medicine Expiry Intelligence** | `backend/app/engines/expiry.py` — Batch-level **FEFO (First-Expired, First-Out)** simulation identifying exact units projected to expire unconsumed locally and quantifying salvageable dollar value. |
| **3. Smart Resource Redistribution** | `backend/app/engines/redistribution.py` — Constraint-validated matching between surplus/expiring donors and at-risk recipients enforcing donor safety buffers, courier transit windows, FEFO shelf-life viability, cold-chain compatibility, and operator authorization (`PROPOSED -> APPROVED -> DISPATCHED / REJECTED`). |
| **4. Intelligent Procurement Planning** | `backend/app/engines/procurement.py` — Reorder Point (`ROP = Demand × LeadTime + SafetyStock`) net of incoming transfers and pending orders, with urgency classification (`IMMEDIATE`, `SOON`, `PLANNED`). |
| **5. AI Decision Intelligence & Context Assistant** | `backend/app/engines/assistant.py` — Context-aware decision assistant supporting root-cause explanations, natural-language queries, and live **what-if demand simulations** (works deterministically out-of-the-box; optionally enhances synthesis when `GEMINI_API_KEY` is configured). |

---

## Architecture

```
frontend/ (React 18 + TypeScript + Tailwind + Vitest)
   └── Interactive SVG Forecast Curves, Facility Topology Map,
       Inventory Matrix, Redistribution Workflow, Procurement Planner, AI Copilot
          │  REST / JSON (typed contracts)
          ▼
backend/ (FastAPI + Pydantic v2 + Pytest)
   ├── engines/forecasting.py     -> Depletion curves & risk classification
   ├── engines/expiry.py          -> FEFO batch wastage analysis
   ├── engines/redistribution.py  -> Constraint-validated transfer optimizer
   ├── engines/procurement.py     -> Lead-time ROP & order planner
   ├── engines/assistant.py       -> Context-aware NL & what-if engine
   └── store.py                   -> Thread-safe state, RBAC & audit trail
```

---

## Quick Start (Local Development)

### 1. Backend
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8080
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Automated Testing

### Backend (`pytest` — Forecasting, FEFO, Constraints, RBAC, Security, Assistant)
```bash
cd backend
pytest -v
```

### Frontend (`vitest` + TypeScript type-check + production bundle)
```bash
cd frontend
npm test
npm run build
```

---

## Security & Accessibility Highlights

* **Security:** Zero hardcoded secrets, strict Pydantic input validation, HTTP security headers (`Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`), role-based authorization (`viewer` blocked with `403` on mutations), and an immutable decision audit trail.
* **Accessibility (WCAG AA):** Semantic landmarks (`<nav>`, `<main>`, `<header>`, `<aside>`), skip-to-content link, keyboard-navigable facility map & controls, `aria-live` status/assistant regions, `prefers-reduced-motion` support, and icon + text pairing on every risk badge.

---

## Deploy to Google Cloud Run

```bash
gcloud run deploy medsupply-ai \
  --source . \
  --platform managed \
  --region asia-south1 \
  --allow-unauthenticated
```
*(Optional)* Attach a Gemini API key at deploy time with `--set-env-vars GEMINI_API_KEY=your_key`.
