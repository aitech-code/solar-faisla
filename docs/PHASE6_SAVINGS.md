# Phase 6: Savings and payback

## What it does

The Savings page compares the yearly bill without solar and with solar, **month by month**:

- for the calculator's suggested system
- for every quotation on the Quotations page

For each option it shows:

- the saving in year 1
- the payback period, in years
- the gain after N years (total savings minus cost)

Tapping an option shows its monthly table: units used, solar generated, units bought, units sent to PESCO (or lost), and the bill with and without solar.

## Tariff (verified)

The source is **S.R.O. 279(I)/2026**, Ministry of Energy, 12 Feb 2026. It notifies NEPRA's decision of 11 Feb 2026 for XWDISCOs, PESCO included. The rates come from **Annex-A-1, A-1 Residential, column D** (PDF page 15) and were cross-checked against Annex-C (page 20). They are stored in `src/data/tariffs.ts`.

| Rule | How it is applied |
|---|---|
| Unprotected | All units are charged at the rate of the slab reached; fixed charge = Rs/kW for that slab × sanctioned load |
| Protected (up to 200 units) | Benefit of one previous slab: e.g. 150 units = 100 × 10.54 + 50 × 13.01 |
| Lifeline | All units at 3.95 (up to 50) or 7.74 (51–100); minimum charge Rs 75 (single-phase) or Rs 150 (three-phase) |
| Above the category limit | Billed as unprotected for that month, and flagged |
| 5 kW or more | Time-of-use: peak 46.85, off-peak 34.53; fixed Rs 675/kW on 50% of the sanctioned load |

**Taxes, duty and fuel adjustment** are not part of the tariff. The user enters **one real bill** (units and amount payable), and the app applies **bill ÷ tariff-only amount** as a factor. The factor must be between 1 and 2.5; anything else is treated as a typing mistake.

## Net billing (NEPRA Prosumer Regulations 2026)

| Situation | How it is calculated |
|---|---|
| Three-phase connection and system ≤ sanctioned load | Units bought are charged at the tariff × factor; units sent to PESCO are credited at the **export rate** |
| Single-phase connection, connection type unknown, or system > sanctioned load | **No export**: extra solar units are lost unless a battery stores them |

The **export rate** (national average energy purchase price) has **no official figure**. The default is Rs 10, from news reports (Dawn and Aaj, 10 Feb 2026). It is marked **unverified** on the page and can be changed.

## Energy balance (each month)

- daytime use = use × daytime share
- solar used directly = min(solar, daytime use)
- battery charged = min(surplus, usable kWh × days, night use ÷ efficiency)
- battery discharged = charged × efficiency
- sent to PESCO (or lost) = surplus − charged
- bought from PESCO = use − solar used directly − battery discharged

Tests check two rules on 200 random cases:

- used directly + battery + bought = use
- used directly + charged + sent = solar

## Assumptions (all can be changed on the page)

| Assumption | Default |
|---|---|
| Daytime share of use | 50% |
| Peak-hour share (5 kW and above) | 20% |
| Usable battery share | 90% |
| Battery efficiency | 90% |
| Years to compare | 20 |
| Panel output loss | 0.5% per year |
| Electricity price rise | 0% per year (cautious) |

**Not included:**

- inverter or battery replacement and maintenance
- changes to protected/unprotected status
- the **slab-system change announced in Oct 2026** (Dawn, 27 Oct 2026)
- hour-by-hour patterns and cloudy days
- PESCO's net-billing fees and approval time

## Tests

- **Billing:** 10 hand-checked cases against S.R.O. 279.
  - Example: 250 units, 3 kW, unprotected = 250 × 33.10 + 350 × 3 = Rs 9,325.
- **Energy balance:** hand-checked cases and the 200-case random checks above.
- **Savings:** a hand-checked year with net billing and with no export, plus calibration, degradation, price rise and payback.
- **Browser, 360 px, English and Urdu:**
  - "yearly bill now" matches a by-hand month-by-month total (Rs 197,885)
  - the calibration factor is correct (1.21)
  - wrong bills are flagged
  - a system larger than the sanctioned load gets no net billing
  - single-phase shows lost units
  - no horizontal overflow and no errors
