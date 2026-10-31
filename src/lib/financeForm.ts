/*
  Savings page form: what the user typed, checked and turned into engine inputs.
  Saved on this device only.
*/
import type { ResidentialCategory, ResidentialTariff } from '../data/tariffs'
import { EXPORT_RATE_INFO } from '../data/tariffs'
import { baseMonthlyBill, calibrationFactor, CALIBRATION_LIMITS, type BillingOptions } from '../engine/billing'
import type { ConnectionPhase } from '../data/regulations'
import { parseField } from './calculatorForm'

export interface FinanceForm {
  category: ResidentialCategory
  calUnits: string
  calBill: string
  exportRate: string
  daytimePct: string
  peakPct: string
  batteryUsablePct: string
  batteryEfficiencyPct: string
  years: string
  degradationPct: string
  priceIncreasePct: string
  suggestedSystemCost: string
}

/** Every assumption is visible and editable on the page. */
export const DEFAULT_FINANCE_FORM: FinanceForm = {
  category: 'unprotected',
  calUnits: '',
  calBill: '',
  exportRate: '', // empty = use the current reference export rate
  daytimePct: '50',
  peakPct: '20',
  batteryUsablePct: '90',
  batteryEfficiencyPct: '90',
  years: '20',
  degradationPct: '0.5',
  priceIncreasePct: '0',
  suggestedSystemCost: '',
}

export const FINANCE_RANGES = {
  exportRate: { min: 0, max: 60 },
  daytimePct: { min: 0, max: 100 },
  peakPct: { min: 0, max: 100 },
  batteryUsablePct: { min: 50, max: 100 },
  batteryEfficiencyPct: { min: 50, max: 100 },
  years: { min: 1, max: 30 },
  degradationPct: { min: 0, max: 3 },
  priceIncreasePct: { min: 0, max: 30 },
} as const
export type FinanceField = keyof typeof FINANCE_RANGES

export interface FinanceParsed {
  values: Record<FinanceField, number>
  errors: Partial<Record<FinanceField | 'calibration' | 'suggestedSystemCost', true>>
  calibration:
    | { status: 'none' }
    | { status: 'ok'; factor: number }
    | { status: 'invalid'; expectedRange: [number, number] | null }
  suggestedSystemCost: number | null
}

export function parseFinanceForm(
  f: FinanceForm,
  billingBase: Omit<BillingOptions, 'category' | 'peakShare'> | null,
  tariff: ResidentialTariff,
  defaultExportRate: number = EXPORT_RATE_INFO.defaultRate,
): FinanceParsed {
  const errors: FinanceParsed['errors'] = {}
  const values = {} as Record<FinanceField, number>
  for (const key of Object.keys(FINANCE_RANGES) as FinanceField[]) {
    const v = parseField(f[key])
    const r = FINANCE_RANGES[key]
    if (key === 'exportRate' && v.kind === 'empty') {
      values.exportRate = defaultExportRate
      continue
    }
    if (v.kind === 'number' && v.value >= r.min && v.value <= r.max && (key !== 'years' || Number.isInteger(v.value))) {
      values[key] = v.value
    } else {
      errors[key] = true
      values[key] = Number(DEFAULT_FINANCE_FORM[key])
    }
  }

  let calibration: FinanceParsed['calibration'] = { status: 'none' }
  const u = parseField(f.calUnits)
  const b = parseField(f.calBill)
  if (u.kind !== 'empty' || b.kind !== 'empty') {
    if (u.kind === 'number' && b.kind === 'number' && billingBase) {
      const opts = { ...billingBase, category: f.category, peakShare: values.peakPct / 100 }
      const c = calibrationFactor(u.value, b.value, opts, tariff)
      const base = baseMonthlyBill(u.value, opts, tariff).totalRs
      calibration = c.ok
        ? { status: 'ok', factor: c.factor }
        : { status: 'invalid', expectedRange: base > 0 ? [Math.round(base * CALIBRATION_LIMITS.min), Math.round(base * CALIBRATION_LIMITS.max)] : null }
    } else {
      calibration = { status: 'invalid', expectedRange: null }
    }
    if (calibration.status === 'invalid') errors.calibration = true
  }

  const cost = parseField(f.suggestedSystemCost)
  if (cost.kind === 'invalid') errors.suggestedSystemCost = true
  return { values, errors, calibration, suggestedSystemCost: cost.kind === 'number' && cost.value > 0 ? cost.value : null }
}

export const FINANCE_STORAGE_KEY = 'solar-faisla:finance:v1'

export function restoreFinanceForm(raw: string | null): FinanceForm {
  if (!raw) return DEFAULT_FINANCE_FORM
  try {
    const o: unknown = JSON.parse(raw)
    if (!o || typeof o !== 'object' || Array.isArray(o)) return DEFAULT_FINANCE_FORM
    const r = o as Record<string, unknown>
    const out: FinanceForm = { ...DEFAULT_FINANCE_FORM }
    for (const key of Object.keys(DEFAULT_FINANCE_FORM) as (keyof FinanceForm)[]) {
      const v = r[key]
      if (key === 'category') {
        if (v === 'lifeline' || v === 'protected' || v === 'unprotected') out.category = v
      } else if (typeof v === 'string' && v.length <= 20) {
        out[key] = v
      }
    }
    return out
  } catch {
    return DEFAULT_FINANCE_FORM
  }
}

export function exportRegimeFor(phase: ConnectionPhase | null, eligiblePhases: ConnectionPhase[]): 'net_billing' | 'no_export' {
  return phase !== null && eligiblePhases.includes(phase) ? 'net_billing' : 'no_export'
}
