/*
  Bill savings and payback (pure functions) — ARCHITECTURE.md §6.4–6.5.

  Year 1, month by month:
    without solar : bill(load)                       × calibration factor
    with solar    : bill(import) × factor − export × export rate   (net billing)
                    bill(import) × factor                          (no export: surplus is lost)
  Later years: generation falls by `degradationPct` a year; bills and the
  export rate rise by `priceIncreasePct` a year (0% by default = today's prices).
  Payback = the point where cumulative savings reach the system cost.

  Not included (shown to the user): battery or inverter replacement, maintenance,
  change of protected/unprotected status, future tariff structures.
*/
import type { ResidentialTariff } from '../data/tariffs'
import { baseMonthlyBill, type BillingOptions } from './billing'
import { monthlyBalance, type BalanceSettings, type MonthBalance } from './energyBalance'
import { roundTo } from './units'

export type ExportRegime = 'net_billing' | 'no_export'

export interface ScenarioInput {
  systemKWp: number
  batteryUsableKWh: number
  costRs: number | null
  regime: ExportRegime
}

export interface FinanceSettings {
  billing: BillingOptions
  /** Taxes + duties + fuel adjustment, from the user's own bill (1 = none). */
  calibrationFactor: number
  exportRatePerKWh: number
  balance: Omit<BalanceSettings, 'batteryUsableKWh'>
  /** kWh per kWp per month (PVGIS), already including system losses. */
  monthlyYield: readonly number[]
  extraShadingLossPct: number
  years: number
  degradationPct: number
  priceIncreasePct: number
}

export interface MonthResult extends MonthBalance {
  billWithout: number
  importBill: number
  exportCredit: number
  billWith: number
  exceededCategory: boolean
}

export interface ScenarioResult {
  months: MonthResult[] // year 1
  year1BillWithout: number
  year1BillWith: number
  year1Savings: number
  year1ExportKWh: number
  year1ImportKWh: number
  /** Generation lost because there is no export and no room in the battery (no-export regime). */
  year1WastedKWh: number
  /** Savings for each year 1..years. */
  yearlySavings: number[]
  simplePaybackYears: number | null
  paybackYears: number | null
  totalSavings: number
  netGain: number | null
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

function yearMonths(
  load: readonly number[],
  scenario: ScenarioInput,
  s: FinanceSettings,
  tariff: ResidentialTariff,
  year: number,
): MonthResult[] {
  const degradation = Math.pow(1 - s.degradationPct / 100, year - 1)
  const price = Math.pow(1 + s.priceIncreasePct / 100, year - 1)
  const shade = 1 - s.extraShadingLossPct / 100
  const generation = s.monthlyYield.map((y) => scenario.systemKWp * y * shade * degradation)
  const balance = monthlyBalance(load, generation, { ...s.balance, batteryUsableKWh: scenario.batteryUsableKWh })

  return balance.map((b, i) => {
    const without = baseMonthlyBill(load[i], s.billing, tariff).totalRs * s.calibrationFactor * price
    // Peak hours are in the evening, when panels produce nothing: the peak units are
    // still bought from PESCO (unless the battery covers them). So the units bought
    // are peak first: peak = min(units bought, this month's peak use).
    const peakUse = load[i] * s.billing.peakShare
    const imp = baseMonthlyBill(b.import, { ...s.billing, peakUnits: Math.min(b.import, peakUse) }, tariff)
    const importBill = imp.totalRs * s.calibrationFactor * price
    const exportCredit = scenario.regime === 'net_billing' ? b.export * s.exportRatePerKWh * price : 0
    return {
      ...b,
      billWithout: roundTo(without, 0),
      importBill: roundTo(importBill, 0),
      exportCredit: roundTo(exportCredit, 0),
      billWith: roundTo(importBill - exportCredit, 0),
      exceededCategory: imp.exceededCategory,
    }
  })
}

export function runScenario(load: readonly number[], scenario: ScenarioInput, s: FinanceSettings, tariff: ResidentialTariff): ScenarioResult {
  if (!(scenario.systemKWp >= 0)) throw new RangeError('systemKWp must be ≥ 0')
  if (!(s.calibrationFactor >= 1 && s.calibrationFactor <= 2.5)) throw new RangeError('calibrationFactor must be 1..2.5')
  if (!(s.exportRatePerKWh >= 0)) throw new RangeError('exportRatePerKWh must be ≥ 0')
  if (!(Number.isInteger(s.years) && s.years >= 1 && s.years <= 30)) throw new RangeError('years must be 1..30')

  const yearlySavings: number[] = []
  let months: MonthResult[] = []
  for (let y = 1; y <= s.years; y++) {
    const m = yearMonths(load, scenario, s, tariff, y)
    if (y === 1) months = m
    yearlySavings.push(roundTo(sum(m.map((x) => x.billWithout)) - sum(m.map((x) => x.billWith)), 0))
  }

  const cost = scenario.costRs
  let paybackYears: number | null = null
  if (cost !== null && cost > 0) {
    let cumulative = 0
    for (let i = 0; i < yearlySavings.length; i++) {
      const next = cumulative + yearlySavings[i]
      if (next >= cost && yearlySavings[i] > 0) {
        paybackYears = roundTo(i + (cost - cumulative) / yearlySavings[i], 1)
        break
      }
      cumulative = next
    }
  }
  const year1Savings = yearlySavings[0]
  const totalSavings = sum(yearlySavings)

  return {
    months,
    year1BillWithout: sum(months.map((m) => m.billWithout)),
    year1BillWith: sum(months.map((m) => m.billWith)),
    year1Savings,
    year1ExportKWh: roundTo(sum(months.map((m) => m.export)), 0),
    year1ImportKWh: roundTo(sum(months.map((m) => m.import)), 0),
    year1WastedKWh: scenario.regime === 'no_export' ? roundTo(sum(months.map((m) => m.export)), 0) : 0,
    yearlySavings,
    simplePaybackYears: cost !== null && cost > 0 && year1Savings > 0 ? roundTo(cost / year1Savings, 1) : null,
    paybackYears,
    totalSavings,
    netGain: cost !== null ? roundTo(totalSavings - cost, 0) : null,
  }
}
