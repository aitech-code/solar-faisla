# Phase 4: Solar size calculator

## What it does

1. **Your connection.** You choose single-phase, three-phase or "not sure", and can enter your sanctioned load in kW (optional).
2. **Units from your bills.** You enter units for 12 months. At least 6 are needed; any missing months are filled with your average and marked as estimated.
3. **Roof and assumptions.** You can enter roof area, shading, a coverage target, panel size and roof space per kWp. Every assumption is shown on screen and can be changed.
4. **Results:**
   - yearly units, monthly average, highest month and summer share
   - system size in kWp and number of panels
   - estimated yearly generation and roof space needed
   - which limit decided the size: your units, your sanctioned load, or your roof
   - a month-by-month chart, with the same numbers available as a table
   - a net-billing eligibility check against the NEPRA (Prosumer) Regulations 2026

The form is remembered **on this device only**. It is not sent anywhere.

## Rules used (checked against the notified text, S.R.O. 251(I)/2026, dated 9 Feb 2026)

| Rule | Regulation |
|---|---|
| Only 3-phase 400 V or 11 kV consumers may apply | 2(1)(v) |
| System size may not exceed sanctioned load | 3(2) |
| PESCO may refuse when the transformer already has 80% of its capacity in solar | 3(5) proviso |
| Load-flow study required at 250 kW and above | 3(3) |
| Agreement term is 5 years | 7(1) |
| Imported units are billed at the applicable tariff | 14(1)(a) |
| Exported units are paid at the national average energy purchase price | 14(1)(b) |

The regulations **do not state a Rs/kWh figure** for the export price, so the app does not use one. Savings come in Phase 6.

## Step: load the real solar data for Peshawar (run once on your PC)

PVGIS (the European Commission's solar database) does not allow requests from browsers, so the data is downloaded once by a script:

```
npm run fetch:pvgis
```

The script:

- asks PVGIS for the monthly output of 1 kWp at Peshawar (34.01444 N, 71.5675 E; coordinates from the Wikipedia infobox)
- saves `src/data/solar/peshawar.json`, which the app uses
- saves `scripts/pvgis-raw/peshawar.json`, the untouched PVGIS answer, kept so the numbers can be checked
- saves `supabase/data/solar_resource_peshawar.sql`, which can store the same data in Supabase later as a draft
- prints the 12 monthly values and the yearly total

If PVGIS sends something unexpected, the script **stops with an error and saves nothing wrong**.

## How it was tested

- **Engine.** Eight hand-calculated sizing cases are tested: by consumption, by sanctioned load, single-phase, by roof, shading, exact fit, unknown inputs and a tiny roof. Another test checks that the monthly generation adds up to the yearly figure.
- **Form.** Tests cover comma numbers, rejecting letters and negative numbers, the 6-month minimum, and restoring a saved form.
- **PVGIS script.** It was run end to end with a FICTIONAL mock answer, because PVGIS is blocked from the build workspace. The generated SQL was inserted into the test database successfully.
- **Browser, 360 px width, English and Urdu.** Checks covered:
  - right-to-left layout and no horizontal overflow
  - the chart and the error messages
  - the form being remembered after a reload
  - no console errors

**Not yet tested:** real PVGIS data. You need to run `npm run fetch:pvgis` on your PC first.
