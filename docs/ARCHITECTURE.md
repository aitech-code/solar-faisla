# Solar Faisla — Phase 1: Requirements Review & Architecture

Version 0.1 · 30 October 2026 · Status: proposed (for owner review before Phase 2)

> Solar Faisla gives preliminary estimates and comparisons. It is not a certified engineering design, not financial advice, and not an installer. Every number it shows must be traceable to an input, a dated assumption, or a dated source.

---

## 1. Summary of key decisions

| # | Decision | Why |
|---|---|---|
| D1 | **Local-first app**: a customer can use the calculator and comparison without an account; data stays in the browser until they choose to save. | Privacy by default; no email/SMS cost; faster for low-cost phones. |
| D2 | **Optional account** (Supabase Auth) to save projects across devices. Every saved project is visible only to its owner (Row Level Security). | Requirement: keep projects and quotations private. |
| D3 | **All calculations in pure TypeScript modules** (`src/engine/`) with no React, no network, no AI. Unit-tested with hand-calculated reference cases. | Requirement: deterministic, testable finance. |
| D4 | **Monthly energy-balance model** (12 months, day/night split, simple battery) for v1, not hourly simulation. Its limits are shown in the app. | Hourly needs load profiles customers don't have. Monthly is transparent and testable. |
| D5 | **Solar resource data is pre-computed per city** from PVGIS (EU JRC) by an admin script and stored with source and date. The browser never calls PVGIS. | PVGIS forbids browser (AJAX/CORS) calls; pre-computing makes results repeatable and auditable. |
| D6 | **Regulations and tariffs are versioned database records** (effective date, source document, verification status). The engine receives them as inputs. Nothing regulatory is hard-coded. | Pakistan's rules changed in 2026 and reports conflict (see §3). |
| D7 | **Billing regimes are pluggable**: `legacy_net_metering`, `net_billing`, and `no_export`. Each regulatory version names its regime. | Must never assume solar units are credited at the retail tariff. |
| D8 | **Reports via the browser's Print → Save as PDF** with a print-optimised page in v1. | Gives correct Urdu (Nastaliq) shaping for free. Most JS PDF libraries render Urdu poorly. Revisit in Phase 8. |
| D9 | **Quotation review produces "questions to ask"**, never accusations. Wording: "not stated", "unverified claim", "differs from quotation B". | Avoids misleading users and unfair claims about installers. |
| D10 | **Independence policy** in the app and code: no paid ranking, no affiliate links in comparison results, no "recommended installer". | Product requirement. |
| D11 | **Bill upload is optional and private.** v1 uses manual entry of units and amounts. Uploaded images go to a private storage bucket, with a "delete my files" button. No OCR in v1. | Bills contain name, address and reference number. Manual entry is reliable and free. |

---

## 2. Requirements review — gaps, risks and corrections

| # | Topic | Issue found | Resolution |
|---|---|---|---|
| R1 | Regulations | NEPRA notified new prosumer rules in February 2026. News reports disagree on how existing net-metering customers are treated and on the buyback rate (§3). | Admin enters each rule version from the **official NEPRA document**, marked *verified* only after checking the gazette or regulation PDF. Unverified → the app shows a warning and runs scenarios rather than one answer. |
| R2 | Tariffs | Residential bills include slabs (protected/unprotected), possible time-of-use, fixed charges, fuel/quarterly adjustments, and taxes/duties. | Generic tariff model (§6.4). v1 supports energy slabs, TOU periods, fixed monthly charges and percentage/fixed taxes. Anything not modelled is listed as "not included" on results and reports. |
| R3 | System size limits | New rules reportedly limit system capacity to sanctioned load. | Sizing checks proposed kW against sanctioned load and the active regulatory version's limits, and warns. Never silently caps. |
| R4 | Solar generation | Requirement says "seasonal generation". | Monthly specific yield (kWh/kWp per month) per city from PVGIS, with orientation/tilt and shading factors applied transparently. |
| R5 | Missing bills | Customers often have only a few months of bills. | Fill rules (§6.1) with every filled month flagged. Fewer than 3 real months → result marked "low confidence". |
| R6 | Day/night usage | Customers rarely know their split. | Default 50/50 with a guided question ("Who is home in the day? AC in daytime?") offering 35/50/65% presets. Shown as an assumption. |
| R7 | Batteries | Real behaviour depends on hourly profiles, depth of discharge and inverter settings. | Simple monthly model: usable kWh × round-trip efficiency × days, limited by daytime surplus and night load. Labelled "approximate". |
| R8 | Equipment data | Must not invent specifications. | Catalogue entries only from manufacturer datasheets (stored URL or file, date, verifier). A quotation can reference an uncatalogued model; the app says "not in catalogue – verify datasheet". |
| R9 | Installer claims | "Tier-1", "zero bill", "25-year warranty" are often vague. | Rule-based checks (§6.6) produce questions and warnings. They never label an installer dishonest. |
| R10 | Privacy | Bills and quotations hold personal and commercial data. | RLS owner-only access, private storage, no analytics on content, export and delete controls. |
| R11 | Free tier limits | Supabase free projects pause after inactivity; free auth email is rate-limited. | Local-first design keeps the app usable even if the backend pauses. Magic-link email limits are documented, with a free SMTP option later. |
| R12 | Liability | Users may treat estimates as guarantees. | Disclaimers on every result card and report; all assumptions listed; "preliminary" wording throughout. |

---

## 3. Regulatory context found during review (to be verified — not used as data)

These are **news reports**, not official sources. They are recorded only to show why the regulatory database must be versioned. **None of these figures will be entered into the app until checked against official NEPRA documents.**

| Source (date) | Reported |
|---|---|
| Express Tribune (9 Feb 2026) | "NEPRA (Prosumer) Regulations, 2026" notified, replacing the 2015 net-metering regulations. 5-year agreements. Capacity limited to sanctioned load. 80% transformer cap. Buyback "discussed at Rs 11" but "not notified". Existing prosumers continue until their agreements expire. |
| Dawn (10 Feb 2026) | Existing prosumers shifted "immediately" to net billing, with export credit for one month instead of three. New exports at about Rs 10–11 (national average energy purchase price). Imports billed at the applicable tariff (about Rs 37–55/unit before taxes). |
| ProPakistani (22 Dec 2025) | Earlier **draft** proposing gross metering, with an Rs 11.30 feed-in tariff for new installations. Superseded by the final notification. |

**Conflicts:** treatment of existing consumers, and whether the buyback rate is fixed in the regulation or set by reference to the average energy purchase price. The engine therefore takes `export_rate` and `regime` from a **verified regulatory version**. If none is verified, it shows a warning and lets the user compare scenarios, for example "export at Rs 10 / Rs 11 / Rs 0".

---

## 4. System architecture

```
┌──────────────────────── Browser (PWA, React + TypeScript) ────────────────────────┐
│  UI (pages, components, i18n EN/UR, RTL)                                          │
│      │ calls                                                                      │
│  src/engine/   ← pure functions, no network: consumption, sizing, generation,     │
│                  energy balance, billing, finance, quotation checks               │
│      │ inputs come from                                                           │
│  src/data/     ← project store (local-first: IndexedDB/localStorage)              │
│                  + Supabase client (only when signed in / loading reference data) │
└───────────────────────────────┬───────────────────────────────────────────────────┘
                                │ HTTPS (publishable key + user session; RLS enforced)
┌───────────────────────────────▼───────────────────────────────────────────────────┐
│ Supabase (free tier)                                                              │
│  Postgres: projects, bills, quotations (owner-only)                               │
│            equipment, tariffs, regulations, solar resource (public read,          │
│            admin write, published+verified only)                                  │
│  Auth: optional user accounts; admin list                                         │
│  Storage: private bucket for optional bill/quotation uploads                      │
└───────────────────────────────────────────────────────────────────────────────────┘
Admin scripts (run on the admin's PC, not in the browser):
  scripts/fetch-pvgis.ts → fetch monthly PV yield per city → review → insert into solar_resource
Hosting: Cloudflare Pages (free), same as Safar Asaan.
```

---

## 5. Frontend structure (built in Phase 2)

```
solar-faisla/
├─ docs/                      architecture, decisions, test evidence
├─ public/                    icons, manifest, service worker
├─ scripts/                   admin data scripts (PVGIS fetch)
├─ supabase/
│  ├─ migrations/             schema + RLS (Phase 3)
│  └─ tests/                  RLS tests (Phase 3)
└─ src/
   ├─ engine/                 ★ deterministic calculations + tests
   │  ├─ consumption.ts       bills → 12-month profile, fill rules
   │  ├─ sizing.ts            kWp, panels, roof area, limits
   │  ├─ generation.ts        monthly yield × kWp × factors
   │  ├─ energyBalance.ts     self-use, battery, import, export
   │  ├─ billing.ts           tariff + regime → monthly bill
   │  ├─ finance.ts           savings, payback, scenarios
   │  ├─ quotationChecks.ts   completeness, consistency, claims
   │  ├─ units.ts             safe maths (no NaN, no ÷0), rounding
   │  └─ *.test.ts
   ├─ types/                  shared types (Project, Tariff, Quotation…)
   ├─ data/                   local store, Supabase access, mappers
   ├─ i18n/                   English/Urdu strings (same pattern as Safar Asaan)
   ├─ components/             cards, tables, charts (Recharts), forms
   ├─ pages/                  Dashboard, Calculator, Bills, Quotations,
   │                          Compare, Finance, Equipment, Rules, Report, Admin
   └─ admin/                  admin-only pages (lazy-loaded)
```

**Routes:** `/` dashboard · `/project/:id/calculator` · `/project/:id/bills` · `/project/:id/quotes` · `/project/:id/compare` · `/project/:id/finance` · `/project/:id/report` · `/equipment` · `/rules` · `/admin`

**Design:** emerald and white, card-based dashboard, mobile-first, Urdu RTL using logical CSS properties, large tap targets, plain-language labels with an "ℹ What does this mean?" explainer on every technical field.

---

## 6. Calculation engine specification

All functions are pure, typed, and return `{ value, assumptions[], warnings[] }`, so the UI and report can list exactly what was assumed. Energy is in kWh, power in kW, money in PKR. Division always uses `safeDivide(a, b, fallback)`.

### 6.1 Consumption profile (`consumption.ts`)
- Input: up to 12 bills `{month, kWh, amountPKR?, isEstimatedReading?}`.
- Output: 12 monthly kWh values, each tagged `actual` or `filled`.
- Fill rule (v1): if ≥ 3 actual months, `filled = average(actual months) × seasonalFactor(month)`, where the seasonal factors come from the customer's own data when available, otherwise flat (1.0). Flat is shown as an assumption.
- Fewer than 3 actual months → `confidence = low`, with a warning.
- Rejects negative values, more than 12 entries, and duplicate months.

### 6.2 Preliminary sizing (`sizing.ts`)
- `annualLoad = Σ monthly kWh`
- `specificYield = Σ monthly yield (kWh/kWp/yr)` for the city from `solar_resource`, after the orientation and shading factor.
- `targetKWp = annualLoad × offsetTarget ÷ specificYield` (offsetTarget default 100%, user adjustable).
- Constraints, each producing a warning rather than a silent change:
  - roof: `maxKWp_roof = usableRoofArea ÷ areaPerKWp`, where `areaPerKWp` comes from the chosen panel's dimensions plus a spacing factor (shown).
  - sanctioned load / regulatory limit from the active regulatory version.
  - budget: `maxKWp_budget = budget ÷ pricePerWatt × 1000` only if the user enters a price assumption.
- `panelCount = ceil(kWp × 1000 ÷ panelWp)`; `actualKWp = panelCount × panelWp ÷ 1000`.
- Inverter suggestion: AC rating range from a DC/AC ratio band (an assumption shown to the user, with a check against the active rule's limits).

### 6.3 Generation & energy balance (`generation.ts`, `energyBalance.ts`)
For each month *m*:
```
gen[m]       = actualKWp × yield[m] × orientationFactor × shadingFactor × (1 − extraLosses)
                 × (1 − degradation)^(year−1)
dayLoad[m]   = load[m] × dayShare
nightLoad[m] = load[m] − dayLoad[m]
selfUse[m]   = min(gen[m], dayLoad[m])
surplus[m]   = gen[m] − selfUse[m]
charge[m]    = min(surplus[m], batteryUsableKWh × daysInMonth[m])   (0 if no battery)
discharge[m] = min(charge[m] × roundTripEff, nightLoad[m])
export[m]    = surplus[m] − charge[m]
import[m]    = load[m] − selfUse[m] − discharge[m]
```
Invariants checked in tests: every value ≥ 0; `selfUse + discharge + import = load`; `selfUse + charge + export = gen`.

### 6.4 Billing (`billing.ts`)
- **Tariff rule** (versioned): energy slabs and/or TOU periods (rate per kWh), fixed charges (per month or per kW of sanctioned load), and a taxes list (percentage of energy charge or fixed), each with an `included_in_model` flag.
- **Regime handlers** (picked by the regulatory version):
  - `net_billing`: `bill = tariff(import) − export × exportRate` (credit carry-over rule from the regulation version).
  - `legacy_net_metering`: `netUnits = import − export`; positive → billed at tariff; negative → credit per the version's rule.
  - `no_export`: exports earn nothing (also covers zero-export / off-grid setups).
- Baseline bill (without solar) uses the same tariff on `load[m]`, so savings compare like with like.
- The output always includes `regulatoryVersionId`, `tariffVersionId`, their effective dates and verification status.

### 6.5 Finance (`finance.ts`)
- `annualSavings = Σ(baselineBill − billWithSolar) − annualMaintenance`
- `simplePayback = capex ÷ annualSavings` → "not reached" if savings ≤ 0 (no division by zero, no negative paybacks).
- Optional multi-year view: degradation %/yr and tariff escalation %/yr as user-adjustable scenario inputs, shown as scenarios rather than predictions. Battery replacement year and cost are optional inputs.
- Scenario runner: the same engine over a list of `{kWp, battery}` options → comparison table and charts.

### 6.6 Quotation checks (`quotationChecks.ts`)
- **Completeness:** a required-field checklist per item type (panel: brand, model, Wp, quantity, product and performance warranty; inverter: brand, model, AC kW, type, warranty; battery: chemistry, nominal and usable kWh, warranty cycles/years; protection: DC/AC breakers, SPDs, earthing; cables: size and type; mounting: material, galvanisation; charges: installation, net-metering/billing application, taxes).
- **Consistency:** `panelCount × Wp ÷ 1000` vs the stated kWp; DC/AC ratio outside the band; battery usable > nominal; total ≠ sum of items (tolerance shown).
- **Cross-quote comparison:** price per kWp (only when kWp is known), warranty differences, missing items in one quote but not another.
- **Claims → questions:** "zero bill", "100% savings", "Tier-1" or a warranty without the warrantor named → "Ask the installer to confirm in writing…".
- **No automatic winner.** The summary shows strengths, gaps and questions for each quote.

---

## 7. Database design (implemented in Phase 3)

Requested tables, plus four supporting tables (marked +):

| Table | Purpose | Access (RLS) |
|---|---|---|
| `solar_projects` | One customer project: city, Disco, category, sanctioned load, roof, preferences | Owner only |
| `electricity_bills` | Monthly kWh and amount per project, `is_estimated`, optional private file path | Owner only |
| `quotations` | Installer name (free text), date, total, validity, notes, optional file | Owner only |
| `quotation_items` | Line items: type, brand, model, qty, rating, warranty, price, optional `equipment_id` | Owner only (via quotation) |
| `equipment_catalog` | Verified datasheet specs, source URL/file, verified_at, verified_by | Public read (verified only); admin write |
| `tariff_rules` | Versioned tariff: Disco, category, components JSON (schema-validated), effective_from/to, source, status | Public read (published); admin write |
| `regulatory_rules` | Versioned regulation: name, regime, export compensation basis, limits, carry-over rule, effective_from/to, source document, status | Public read (published); admin write |
| + `solar_resource` | City → 12 monthly kWh/kWp values, tilt/azimuth basis, data source (PVGIS DB name/version), fetched_at | Public read; admin write |
| + `admin_users` | Who may edit reference data (same pattern as Safar Asaan) | Admin only |
| + `cities` / `discos` | Reference lists that the other tables point to | Public read; admin write |
| + `project_scenarios` | Saved sizing/battery scenarios per project | Owner only |

Common rules: UUID keys, `created_at`/`updated_at` triggers, CHECK constraints (no negative kWh, prices or kW; warranties within range; `effective_to > effective_from`), "verified requires date + source", and indexes on foreign keys and `(disco, category, effective_from)`. Statuses: `draft → published` and `unverified → verified → superseded`.

---

## 8. Security & privacy
- Only the publishable key in the browser; the app refuses secret keys (reused from Safar Asaan).
- RLS: `owner_id = auth.uid()` on all customer tables. Reference tables read-only for the public. Writes are admin-only via `is_admin()`.
- Storage: private bucket; paths prefixed with the user id; signed URLs; user-initiated delete.
- No third-party analytics on project content. No AI calls in v1.
- Input validation in both the UI (friendly messages) and the database (constraints).

---

## 9. Testing strategy
| Level | Tool | What |
|---|---|---|
| Engine unit tests | Vitest | Hand-calculated reference cases for every formula; invariants; edge cases (0 kWh, no roof, no battery, savings ≤ 0, missing months, huge values) |
| Property tests | Vitest + generated inputs | Energy conservation holds for random valid inputs |
| Database | SQL test script (rollback) | RLS: user A cannot read user B's projects; public cannot write reference data |
| Integration | Vitest + local Postgres/PostgREST | App data layer against the real schema |
| UI/E2E | Playwright | Main flows at 360 px, Urdu RTL, accessibility scan (axe), slow-network check |

A feature is called "working" only after its tests pass and the evidence is recorded in `docs/`.

---

## 10. Free services used
| Need | Service | Free-tier note |
|---|---|---|
| Hosting | Cloudflare Pages | Same as Safar Asaan |
| Database / auth / storage | Supabase | Pauses after inactivity; limited storage. Local-first design reduces the impact. |
| Solar data | PVGIS (EU JRC) | Server/script access only; no browser calls. Attribution and data policy to be confirmed in Phase 4. |
| Charts | Recharts | Open source |
| Code and CI | GitHub | Free |

---

## 11. Phase plan & acceptance criteria
| Phase | Deliverable | Done when |
|---|---|---|
| 1 | This document | Owner approves decisions D1–D11 and the open questions (§12) |
| 2 | Project scaffold, layout, navigation, EN/UR + RTL, design system, dashboard shell | Builds; lint clean; 360 px and RTL screenshots checked |
| 3 | Schema, RLS, seed (clearly fictional), RLS tests | All RLS tests pass locally and on Supabase |
| 4 | Consumption + sizing + generation engine and calculator UI; PVGIS script | Reference-case tests pass; PVGIS data for one city stored with source |
| 5 | Quotation entry and comparison + checks | Completeness/consistency tests pass; two-quote demo works |
| 6 | Energy balance, billing regimes, finance, scenarios, charts | Invariant and reference tests pass; warnings when rules unverified |
| 7 | Equipment catalogue + regulatory/tariff admin | Admin can add verified versions; public sees published only |
| 8 | Printable report (EN/UR) | Print-to-PDF checked in Chrome/Android; Urdu renders correctly |
| 9 | Full test pass, PWA, deployment | All suites green; live on Cloudflare Pages |

---

## 12. Open questions for the owner (answer before Phase 2)
1. **Accounts:** OK to start local-first, with sign-in only for saving across devices?
2. **First city/Disco to support with verified data:** e.g. Peshawar / PESCO?
3. **Customer categories for v1:** residential only, or residential + commercial?
4. **Regulatory source:** will you obtain the official NEPRA (Prosumer) Regulations 2026 PDF and the current PESCO tariff schedule for the admin to enter?
5. **Branding:** is the name "Solar Faisla" final? Do you have a logo, or should Phase 2 include a simple one?

## 13. Sources consulted in Phase 1
- Express Tribune, "NEPRA rolls out new regulations abolishing net metering", 9 Feb 2026 — https://tribune.com.pk/story/2591628/nepra-rolls-out-new-regulations-abolishing-net-metering
- Dawn, "Nepra pulls the plug on net-metering", 10 Feb 2026 — https://www.dawn.com/news/1972203
- ProPakistani, "Here's How NEPRA's New Gross Metering Will Work for Solar Users", 22 Dec 2025 (draft stage) — https://propakistani.pk/2025/12/22/heres-how-nepras-new-gross-metering-will-work-for-solar-users/
- EU JRC, PVGIS API non-interactive service (no AJAX/CORS; 30 calls/s per IP) — https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/using-pvgis-5/api-non-interactive-service_en
