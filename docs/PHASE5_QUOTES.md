# Phase 5: Quotation comparison

## What it does

- You can enter **up to 3 installer quotations**, using the same sections a real quotation has: panels, inverter, battery, structure and wiring, earthing, installation, and terms.
- A **side-by-side table** shows for each quotation:
  - grand total
  - panel kWp
  - price per watt, with and without the battery
  - panels, inverter and battery
  - how many important points and questions it raised
- **Questions to ask** are listed for each quotation, important ones first. Every finding is worded as a question, never as an accusation.
- The checks use what you entered in the calculator (connection type, sanctioned load and suggested size) when that is available.
- Everything is saved **on this device only**. The page warns users not to type phone numbers, CNIC numbers or bank details.

## Checks

| Group | Checks |
|---|---|
| Arithmetic | Line items compared with the grand total (tolerance: Rs 100 or 0.5%); panel quantity × rate compared with the amount (tolerance: Rs 50); stated kW compared with panels × watts (tolerance: 3%) |
| NEPRA 2026 | Net billing promised on a single-phase connection (reg 2(1)(v)); system larger than sanctioned load (reg 3(2)); who handles the PESCO paperwork |
| Equipment | "Or equivalent" wording; brand or model missing; inverter phase not stated; panels more than 1.3× the inverter's kW (asks for the datasheet); battery and inverter from different brands; battery details missing |
| Warranties | Missing; given as a range (e.g. 3–5 years); unclear wording |
| Workmanship | Structure details, cable lengths, breaker and SPD brands, earthing |
| Terms | Advance payment above 50%; validity date passed or missing; "prices may change" clause; after-sales service under 12 months; no workmanship warranty |
| Calculator | System size more than 25% away from the calculator's suggestion |

The thresholds (1.3×, 50%, 12 months, 25%) are **prompts to ask a question**. They are not limits from any code or standard, and they are listed in `REVIEW_THRESHOLDS` in `src/engine/quotes.ts`.

## How it was tested

- **Two real quotations (8.2 kW and 10.6 kW hybrid, KP, 2026)** were entered exactly as written. The client, supplier, phone and bank details were **removed**.
  - The results match a review done by hand: totals, Rs/W (118.7 and 116.8, or 92.5 and 96.5 without the battery), and the list of findings.
  - Normal rounding (14 × 24,338 = 340,732 against 340,725 written) is correctly **not** flagged.
- A fictional complete quotation raises **no** questions, which shows the checks don't flag everything.
- 77 automated tests pass.
- Browser checks at 360 px, in English and Urdu:
  - right-to-left layout and no sideways scrolling
  - editing a quotation updates the results
  - typing mistakes are flagged
  - add and delete work, with a maximum of 3 quotations
  - quotations are remembered after a page reload
  - no errors
- The demo button loads **fictional** quotations only. The real quotations are used in tests only.
