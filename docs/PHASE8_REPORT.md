# Phase 8: Printable report

## What it does

The **Report** page (`/report`) brings everything entered on this device into one summary. Users can print it, or choose **Save as PDF**, in English or Urdu, whichever language the app is set to.

| Section | Contents |
|---|---|
| 1. Your electricity use | Yearly units, monthly average, highest month, summer share, connection, sanctioned load. A month-by-month table of use and estimated solar (estimated months marked with *). |
| 2. Suggested system | Size and panels, yearly generation, roof space, what limited the size, net-billing eligibility. |
| 3. Compare quotations | A side-by-side table, plus the full numbered list of questions for each quotation. |
| 4. Savings and payback | Yearly bill now and with solar, year-1 saving and payback for each option. Also notes on bill calibration, net billing and the highest month. |
| 5. Sources and assumptions | Tariff (S.R.O. and whether it is verified), export rate and its status, NEPRA rules, solar data, every assumption, disclaimer and independence statement. |

The PDF is made by the browser's own print (decision D8), so Urdu is shaped correctly. When printing:

- The app header, menu, bottom bar and print button are hidden.
- The page is A4.
- On a phone: Chrome menu → **Share** → **Print** → **Save as PDF**.

## Same numbers everywhere

The Savings page and the Report now use **one shared calculation** (`src/lib/savingsModel.ts`), so they can never disagree. A test checks that it gives exactly the engine's hand-checked result (Rs 66,732 a year in the reference case). The browser check showed the same Rs 226,469 / 102,900 / 123,569 on both pages.

The text of quotation questions is also shared (`src/lib/findingText.ts`) between the Quotations page and the Report.

## How it was tested

- **130 tests:** 126 pass, and the 4 skipped are the database end-to-end tests.
- **PDFs generated with Chrome in English and Urdu** (example data and the two anonymised real quotations) and checked page by page. Problems found and fixed:
  - Section numbers showed as ".1" in Urdu; they now show "1."
  - Question numbers 10 and above were cut off.
  - Amounts wrapped onto two lines.
  - A large gap was left on page 1.
- **Phone width (360 px):** no sideways scrolling; wide tables scroll inside their box.
- **Empty state:** with no units entered, the report says so and links to the calculator.
