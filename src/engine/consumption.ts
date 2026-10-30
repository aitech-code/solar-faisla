/*
  Electricity use analysis (pure functions, no React).
  Input: units (kWh) for each calendar month, January..December. A month the
  customer does not know is null; it is filled with the average of the known
  months and marked as estimated, so the user can see it.
*/
import { roundTo } from './units'

export const MONTHS_IN_YEAR = 12
/** Fewer known months than this gives too uncertain a result. */
export const MIN_KNOWN_MONTHS = 6
/** Above this a single home's monthly reading is almost certainly a typing error. */
export const MAX_MONTHLY_KWH = 20000
/** May–September (index 4..8): the hot months when air-conditioning use peaks. */
export const SUMMER_MONTH_INDEXES = [4, 5, 6, 7, 8] as const

export type MonthlyUnits = ReadonlyArray<number | null>

export type ConsumptionError =
  | { code: 'wrong_length' }
  | { code: 'invalid_value'; monthIndex: number }
  | { code: 'too_few_months'; known: number; required: number }

export interface ConsumptionAnalysis {
  /** 12 values in kWh; estimated months filled with the known-month average. */
  monthlyKWh: number[]
  estimated: boolean[]
  knownMonths: number
  annualKWh: number
  averageMonthlyKWh: number
  peakMonthIndex: number
  lowMonthIndex: number
  /** Share of the year's units used in May–September (0..1). */
  summerShare: number
}

export type ConsumptionResult = { ok: true; value: ConsumptionAnalysis } | { ok: false; error: ConsumptionError }

export function isValidMonthlyValue(v: number): boolean {
  return Number.isFinite(v) && v >= 0 && v <= MAX_MONTHLY_KWH
}

export function analyzeConsumption(units: MonthlyUnits): ConsumptionResult {
  if (units.length !== MONTHS_IN_YEAR) return { ok: false, error: { code: 'wrong_length' } }

  const known: number[] = []
  for (let i = 0; i < MONTHS_IN_YEAR; i++) {
    const v = units[i]
    if (v === null) continue
    if (!isValidMonthlyValue(v)) return { ok: false, error: { code: 'invalid_value', monthIndex: i } }
    known.push(v)
  }
  if (known.length < MIN_KNOWN_MONTHS) {
    return { ok: false, error: { code: 'too_few_months', known: known.length, required: MIN_KNOWN_MONTHS } }
  }

  const knownAverage = known.reduce((a, b) => a + b, 0) / known.length
  const estimated = units.map((v) => v === null)
  const monthlyKWh = units.map((v) => (v === null ? roundTo(knownAverage, 1) : v))
  const annualKWh = monthlyKWh.reduce((a, b) => a + b, 0)

  let peak = 0
  let low = 0
  for (let i = 1; i < MONTHS_IN_YEAR; i++) {
    if (monthlyKWh[i] > monthlyKWh[peak]) peak = i
    if (monthlyKWh[i] < monthlyKWh[low]) low = i
  }
  const summer = SUMMER_MONTH_INDEXES.reduce((sum, i) => sum + monthlyKWh[i], 0)

  return {
    ok: true,
    value: {
      monthlyKWh,
      estimated,
      knownMonths: known.length,
      annualKWh: roundTo(annualKWh, 1),
      averageMonthlyKWh: roundTo(annualKWh / MONTHS_IN_YEAR, 1),
      peakMonthIndex: peak,
      lowMonthIndex: low,
      summerShare: annualKWh > 0 ? roundTo(summer / annualKWh, 3) : 0,
    },
  }
}
