/*
  Calculator form: turns what the user typed (text) into checked numbers,
  runs the engine, and remembers the form on this device (local-first).
*/
import { DEFAULT_CITY_ID, isCityId } from '../data/cities'
import type { ConnectionPhase, RegulatoryRule } from '../data/regulations'
import type { SolarResource } from '../data/solarResource'
import { analyzeConsumption, MONTHS_IN_YEAR, type ConsumptionResult } from '../engine/consumption'
import { sizeSystem, type SizingResult } from '../engine/sizing'

export interface CalculatorForm {
  /** Supported city id (src/data/cities.ts); decides the solar data. */
  cityId: string
  months: string[] // 12 entries, January..December
  phase: ConnectionPhase | 'unknown'
  sanctionedLoadKW: string
  roofAreaSqFt: string
  shadingPct: string
  targetPct: string
  panelWatt: string
  sqFtPerKWp: string
}

/** Assumptions are visible and editable in the form; none is hidden in the engine. */
export const ASSUMPTIONS = {
  panelWatt: '550', // a common module size; replace with the size in your quotation
  sqFtPerKWp: '80', // panels plus walking/row space on a flat roof; ask your installer
  targetPct: '100',
  shadingPct: '0',
} as const

export const DEFAULT_FORM: CalculatorForm = {
  cityId: DEFAULT_CITY_ID,
  months: Array(MONTHS_IN_YEAR).fill(''),
  phase: 'unknown',
  sanctionedLoadKW: '',
  roofAreaSqFt: '',
  shadingPct: ASSUMPTIONS.shadingPct,
  targetPct: ASSUMPTIONS.targetPct,
  panelWatt: ASSUMPTIONS.panelWatt,
  sqFtPerKWp: ASSUMPTIONS.sqFtPerKWp,
}

export type FieldValue = { kind: 'empty' } | { kind: 'number'; value: number } | { kind: 'invalid' }

/** Accepts "1,234", " 450 " and "12.5". Anything else is invalid. */
export function parseField(text: string): FieldValue {
  const cleaned = text.replace(/,/g, '').trim()
  if (cleaned === '') return { kind: 'empty' }
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return { kind: 'invalid' }
  return { kind: 'number', value: Number(cleaned) }
}

type Range = { min: number; max: number; required: boolean; minExclusive?: boolean }
export const FIELD_RANGES = {
  sanctionedLoadKW: { min: 0, max: 500, required: false, minExclusive: true },
  roofAreaSqFt: { min: 0, max: 100000, required: false, minExclusive: true },
  shadingPct: { min: 0, max: 90, required: true },
  targetPct: { min: 10, max: 150, required: true },
  panelWatt: { min: 100, max: 1000, required: true },
  sqFtPerKWp: { min: 40, max: 300, required: true },
} satisfies Record<string, Range>

export type NumericField = keyof typeof FIELD_RANGES

function checkRange(v: FieldValue, r: Range): { value: number | null; error: boolean } {
  if (v.kind === 'empty') return { value: null, error: r.required }
  if (v.kind === 'invalid') return { value: null, error: true }
  const tooLow = r.minExclusive ? v.value <= r.min : v.value < r.min
  if (tooLow || v.value > r.max) return { value: null, error: true }
  return { value: v.value, error: false }
}

export interface Evaluation {
  fieldErrors: Partial<Record<NumericField, true>>
  monthErrors: boolean[]
  consumption: ConsumptionResult
  sizing: SizingResult | null
}

export function evaluateForm(form: CalculatorForm, solar: SolarResource | null, rule: RegulatoryRule): Evaluation {
  const monthErrors: boolean[] = []
  const units: (number | null)[] = form.months.map((m) => {
    const v = parseField(m)
    monthErrors.push(v.kind === 'invalid')
    return v.kind === 'number' ? v.value : null
  })

  const fieldErrors: Partial<Record<NumericField, true>> = {}
  const values = {} as Record<NumericField, number | null>
  for (const key of Object.keys(FIELD_RANGES) as NumericField[]) {
    const { value, error } = checkRange(parseField(form[key]), FIELD_RANGES[key])
    values[key] = value
    if (error) fieldErrors[key] = true
  }

  // A month typed wrongly must be fixed, not silently treated as "unknown".
  const consumption: ConsumptionResult = monthErrors.some(Boolean)
    ? { ok: false, error: { code: 'invalid_value', monthIndex: monthErrors.indexOf(true) } }
    : analyzeConsumption(units)

  let sizing: SizingResult | null = null
  if (consumption.ok && consumption.value.annualKWh > 0 && solar && Object.keys(fieldErrors).length === 0) {
    sizing = sizeSystem({
      annualKWh: consumption.value.annualKWh,
      monthlyYield: solar.monthlyKWhPerKWp,
      extraShadingLossPct: values.shadingPct ?? 0,
      targetCoveragePct: values.targetPct ?? 100,
      panelWatt: values.panelWatt ?? 550,
      sanctionedLoadKW: values.sanctionedLoadKW,
      connectionPhase: form.phase === 'unknown' ? null : form.phase,
      roofAreaSqFt: values.roofAreaSqFt,
      sqFtPerKWp: values.sqFtPerKWp ?? 80,
      rule,
    })
  }
  return { fieldErrors, monthErrors, consumption, sizing }
}

// ---------- Remember the form on this device ----------
export const FORM_STORAGE_KEY = 'solar-faisla:calculator:v1'

export function restoreForm(raw: string | null): CalculatorForm {
  if (!raw) return DEFAULT_FORM
  try {
    const p: unknown = JSON.parse(raw)
    if (!p || typeof p !== 'object') return DEFAULT_FORM
    const o = p as Record<string, unknown>
    const str = (v: unknown, fallback: string) => (typeof v === 'string' && v.length <= 20 ? v : fallback)
    const months =
      Array.isArray(o.months) && o.months.length === MONTHS_IN_YEAR ? o.months.map((m) => str(m, '')) : DEFAULT_FORM.months
    const phase = o.phase === 'single' || o.phase === 'three' ? o.phase : 'unknown'
    return {
      // Forms saved before cities were added were for Peshawar.
      cityId: isCityId(o.cityId) ? o.cityId : DEFAULT_CITY_ID,
      months,
      phase,
      sanctionedLoadKW: str(o.sanctionedLoadKW, ''),
      roofAreaSqFt: str(o.roofAreaSqFt, ''),
      shadingPct: str(o.shadingPct, DEFAULT_FORM.shadingPct),
      targetPct: str(o.targetPct, DEFAULT_FORM.targetPct),
      panelWatt: str(o.panelWatt, DEFAULT_FORM.panelWatt),
      sqFtPerKWp: str(o.sqFtPerKWp, DEFAULT_FORM.sqFtPerKWp),
    }
  } catch {
    return DEFAULT_FORM
  }
}

export function loadStoredForm(): CalculatorForm {
  try {
    return restoreForm(window.localStorage.getItem(FORM_STORAGE_KEY))
  } catch {
    return DEFAULT_FORM
  }
}

export function storeForm(form: CalculatorForm): void {
  try {
    window.localStorage.setItem(FORM_STORAGE_KEY, JSON.stringify(form))
  } catch {
    // Private mode or storage full: the calculator still works, it just won't remember.
  }
}
