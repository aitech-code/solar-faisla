/*
  One place that turns everything saved on this device (calculator, quotations,
  savings settings) into the savings results. Used by the Savings page AND the
  Report, so both always show the same numbers.
*/
import { NEPRA_PROSUMER_2026 } from '../data/regulations'
import { PESHAWAR_SOLAR, type SolarResource } from '../data/solarResource'
import type { ResidentialTariff } from '../data/tariffs'
import type { ConsumptionAnalysis } from '../engine/consumption'
import { runScenario, type ScenarioResult } from '../engine/finance'
import { QUOTES_STORAGE_KEY, restoreQuotes, summarizeQuote, type Quote } from '../engine/quotes'
import type { SizingResult } from '../engine/sizing'
import type { TranslationKey } from '../i18n/translations'
import { evaluateForm, loadStoredForm, parseField, type CalculatorForm } from './calculatorForm'
import {
  DEFAULT_FINANCE_FORM,
  exportRegimeFor,
  FINANCE_STORAGE_KEY,
  parseFinanceForm,
  restoreFinanceForm,
  type FinanceForm,
  type FinanceParsed,
} from './financeForm'
import type { ConnectionPhase } from '../data/regulations'

export interface House {
  calcForm: CalculatorForm
  solar: SolarResource | null
  consumption: ConsumptionAnalysis | null
  sizing: SizingResult | null
  sanctionedLoadKW: number | null
  phase: ConnectionPhase | null
  shadingPct: number
}

export function loadHouse(): House {
  const calcForm = loadStoredForm()
  const solar = PESHAWAR_SOLAR.status === 'ok' ? PESHAWAR_SOLAR.data : null
  const ev = evaluateForm(calcForm, solar, NEPRA_PROSUMER_2026)
  const load = parseField(calcForm.sanctionedLoadKW)
  const shading = parseField(calcForm.shadingPct)
  return {
    calcForm,
    solar,
    consumption: ev.consumption.ok ? ev.consumption.value : null,
    sizing: ev.sizing,
    sanctionedLoadKW: load.kind === 'number' && load.value > 0 ? load.value : null,
    phase: calcForm.phase === 'unknown' ? null : calcForm.phase,
    shadingPct: shading.kind === 'number' ? shading.value : 0,
  }
}

export function loadStoredQuotes(): Quote[] {
  try {
    return restoreQuotes(window.localStorage.getItem(QUOTES_STORAGE_KEY))
  } catch {
    return []
  }
}

export function loadStoredFinanceForm(): FinanceForm {
  try {
    return restoreFinanceForm(window.localStorage.getItem(FINANCE_STORAGE_KEY))
  } catch {
    return DEFAULT_FINANCE_FORM
  }
}

export interface ScenarioRow {
  key: string
  label: string
  kWp: number
  batteryKWh: number
  cost: number | null
  /** Larger than the sanctioned load: net billing not allowed (reg 3(2)), so no export assumed. */
  overLoad: boolean
  exportsPaid: boolean
  result: ScenarioResult
}

export interface SavingsModel {
  parsed: FinanceParsed
  regime: 'net_billing' | 'no_export'
  missing: TranslationKey[]
  hasErrors: boolean
  rows: ScenarioRow[]
}

export function buildSavings(args: {
  house: House
  quotes: Quote[]
  form: FinanceForm
  tariff: ResidentialTariff
  exportRate: number
  labels: { calc: string; quote: (n: number) => string }
}): SavingsModel {
  const { house, quotes, form, tariff, labels } = args
  const billingBase = house.sanctionedLoadKW ? { sanctionedLoadKW: house.sanctionedLoadKW, phase: house.phase ?? ('single' as const) } : null
  const parsed = parseFinanceForm(form, billingBase, tariff, args.exportRate)
  const regime = exportRegimeFor(house.phase, NEPRA_PROSUMER_2026.eligiblePhases)
  const missing: TranslationKey[] = []
  if (!house.consumption) missing.push('fin_need_units')
  if (!house.sanctionedLoadKW) missing.push('fin_need_load')
  if (!house.solar) missing.push('fin_need_solar')
  const hasErrors = Object.keys(parsed.errors).length > 0

  const rows: ScenarioRow[] = []
  if (missing.length === 0 && !hasErrors && house.consumption && house.solar && billingBase) {
    const v = parsed.values
    const settings = {
      billing: { ...billingBase, category: form.category, peakShare: v.peakPct / 100 },
      calibrationFactor: parsed.calibration.status === 'ok' ? parsed.calibration.factor : 1,
      exportRatePerKWh: v.exportRate,
      balance: { daytimeShare: v.daytimePct / 100, batteryEfficiency: v.batteryEfficiencyPct / 100 },
      monthlyYield: house.solar.monthlyKWhPerKWp,
      extraShadingLossPct: house.shadingPct,
      years: v.years,
      degradationPct: v.degradationPct,
      priceIncreasePct: v.priceIncreasePct,
    }
    const maxForNetBilling = billingBase.sanctionedLoadKW * NEPRA_PROSUMER_2026.maxSystemVsSanctionedLoad
    const load = house.consumption.monthlyKWh
    const add = (key: string, label: string, kWp: number, batteryKWh: number, cost: number | null) => {
      const overLoad = regime === 'net_billing' && kWp > maxForNetBilling
      rows.push({
        key,
        label,
        kWp,
        batteryKWh,
        cost,
        overLoad,
        exportsPaid: regime === 'net_billing' && !overLoad,
        result: runScenario(
          load,
          { systemKWp: kWp, batteryUsableKWh: (batteryKWh * v.batteryUsablePct) / 100, costRs: cost, regime: overLoad ? 'no_export' : regime },
          settings,
          tariff,
        ),
      })
    }
    if (house.sizing && house.sizing.systemKWp > 0) add('calc', labels.calc, house.sizing.systemKWp, 0, parsed.suggestedSystemCost)
    quotes.forEach((q, i) => {
      const s = summarizeQuote(q)
      if (s.panelKWp && s.panelKWp > 0) add(q.id, q.label.trim() || labels.quote(i + 1), s.panelKWp, s.batteryKWh ?? 0, s.grandTotal)
    })
  }
  return { parsed, regime, missing, hasErrors, rows }
}
