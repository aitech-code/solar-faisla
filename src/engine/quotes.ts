/*
  Quotation review (pure functions, no React).

  A quote is stored exactly as the user typed it (text), so nothing is lost.
  analyzeQuote() reads the numbers, checks the arithmetic and the 2026 rules,
  and returns FINDINGS. Every finding is phrased as a question to ask the
  installer — never as an accusation (architecture decision D9).
*/
import type { ConnectionPhase, RegulatoryRule } from '../data/regulations'
import { roundTo } from './units'

// ---------------------------------------------------------------- data model
export type TriState = 'yes' | 'no' | 'unknown'
export type InverterPhase = 'single' | 'three' | 'unknown'

export interface Quote {
  id: string
  label: string // e.g. "Installer A" — users are advised not to type phone numbers here
  quoteDate: string // yyyy-mm-dd or ''
  validUntil: string // yyyy-mm-dd or ''
  statedSystemKW: string
  grandTotal: string

  panelBrand: string
  panelModel: string
  panelWatt: string
  panelQty: string
  panelRate: string
  panelAmount: string
  panelOrEquivalent: boolean
  panelProductWarranty: string // years, or a range like "12-15"
  panelPerformanceWarranty: string

  inverterBrand: string
  inverterModel: string
  inverterKW: string
  inverterPhase: InverterPhase
  inverterWarranty: string
  inverterAmount: string

  hasBattery: boolean
  batteryBrand: string
  batteryModel: string
  batteryKWh: string
  batteryWarranty: string
  batteryAmount: string

  structureDetails: string
  structureAmount: string
  electricalAmount: string
  cableLengthStated: boolean
  breakerBrandsStated: boolean
  earthingIncluded: TriState
  earthingAmount: string
  installationAmount: string
  otherAmount: string

  netBillingPromised: boolean // quote says "net metering available/included"
  netBillingPaperworkIncluded: TriState
  advancePct: string
  afterSalesMonths: string
  workmanshipWarrantyYears: string
  priceMayChange: boolean
}

export function emptyQuote(id: string, label: string): Quote {
  return {
    id,
    label,
    quoteDate: '',
    validUntil: '',
    statedSystemKW: '',
    grandTotal: '',
    panelBrand: '',
    panelModel: '',
    panelWatt: '',
    panelQty: '',
    panelRate: '',
    panelAmount: '',
    panelOrEquivalent: false,
    panelProductWarranty: '',
    panelPerformanceWarranty: '',
    inverterBrand: '',
    inverterModel: '',
    inverterKW: '',
    inverterPhase: 'unknown',
    inverterWarranty: '',
    inverterAmount: '',
    hasBattery: false,
    batteryBrand: '',
    batteryModel: '',
    batteryKWh: '',
    batteryWarranty: '',
    batteryAmount: '',
    structureDetails: '',
    structureAmount: '',
    electricalAmount: '',
    cableLengthStated: false,
    breakerBrandsStated: false,
    earthingIncluded: 'unknown',
    earthingAmount: '',
    installationAmount: '',
    otherAmount: '',
    netBillingPromised: false,
    netBillingPaperworkIncluded: 'unknown',
    advancePct: '',
    afterSalesMonths: '',
    workmanshipWarrantyYears: '',
    priceMayChange: false,
  }
}

// ---------------------------------------------------------------- parsing
/** "1,234.5" → 1234.5; empty or anything odd → null. */
export function num(text: string): number | null {
  const cleaned = text.replace(/,/g, '').trim()
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null
  return Number(cleaned)
}

export type Warranty = { kind: 'empty' } | { kind: 'years'; years: number } | { kind: 'range'; min: number; max: number } | { kind: 'unclear' }

/** Accepts "12", "12 years", "3-5", "3–5 years", "3 to 5". */
export function parseWarranty(text: string): Warranty {
  const t = text.trim().toLowerCase().replace(/years?|yrs?|سال/g, '').trim()
  if (t === '') return { kind: 'empty' }
  const single = /^(\d{1,2}(?:\.\d)?)$/.exec(t)
  if (single) return { kind: 'years', years: Number(single[1]) }
  const range = /^(\d{1,2})\s*(?:-|–|—|to|\/)\s*(\d{1,2})$/.exec(t)
  if (range) {
    const a = Number(range[1])
    const b = Number(range[2])
    return a === b ? { kind: 'years', years: a } : { kind: 'range', min: Math.min(a, b), max: Math.max(a, b) }
  }
  return { kind: 'unclear' }
}

// ---------------------------------------------------------------- findings
export type FindingCode =
  | 'total_mismatch'
  | 'panel_line_math'
  | 'size_mismatch'
  | 'panel_size_missing'
  | 'above_sanctioned_load'
  | 'net_billing_single_phase'
  | 'dc_ac_ratio_high'
  | 'panel_or_equivalent'
  | 'panel_brand_missing'
  | 'panel_model_missing'
  | 'inverter_brand_missing'
  | 'inverter_model_missing'
  | 'inverter_phase_unknown'
  | 'battery_details_missing'
  | 'battery_inverter_brand_differs'
  | 'warranty_missing'
  | 'warranty_range'
  | 'warranty_unclear'
  | 'structure_details_missing'
  | 'cable_length_missing'
  | 'breaker_brands_missing'
  | 'earthing_missing'
  | 'net_billing_paperwork_unknown'
  | 'advance_high'
  | 'validity_expired'
  | 'validity_missing'
  | 'price_may_change'
  | 'after_sales_short'
  | 'workmanship_missing'
  | 'size_vs_calculator'

export type Severity = 'important' | 'question'
export type WarrantyPart = 'panel_product' | 'panel_performance' | 'inverter' | 'battery'

export interface Finding {
  code: FindingCode
  severity: Severity
  params?: Record<string, string | number>
}

export interface QuoteContext {
  today: string // yyyy-mm-dd
  rule: RegulatoryRule
  connectionPhase: ConnectionPhase | null
  sanctionedLoadKW: number | null
  suggestedKWp: number | null // from the calculator, if available
}

/** Thresholds are review prompts, not limits from any code or standard. */
export const REVIEW_THRESHOLDS = {
  totalTolerancePct: 0.5,
  totalToleranceRs: 100,
  lineToleranceRs: 50,
  sizeTolerancePct: 3,
  dcAcRatio: 1.3,
  advancePct: 50,
  afterSalesMonths: 12,
  calculatorDifferencePct: 25,
} as const

export interface QuoteSummary {
  panelKWp: number | null
  grandTotal: number | null
  sumOfParts: number | null
  pricePerWatt: number | null
  pricePerWattExBattery: number | null
  batteryKWh: number | null
  inverterKW: number | null
}

export interface QuoteAnalysis {
  summary: QuoteSummary
  findings: Finding[]
}

const pct = (a: number, b: number) => (Math.abs(a - b) / b) * 100

export function summarizeQuote(q: Quote): QuoteSummary {
  const watt = num(q.panelWatt)
  const qty = num(q.panelQty)
  const panelKWp = watt !== null && qty !== null && watt > 0 && qty > 0 ? roundTo((watt * qty) / 1000, 3) : num(q.statedSystemKW)

  const parts = [
    q.panelAmount,
    q.inverterAmount,
    q.hasBattery ? q.batteryAmount : '',
    q.structureAmount,
    q.electricalAmount,
    q.earthingAmount,
    q.installationAmount,
    q.otherAmount,
  ]
    .map(num)
    .filter((v): v is number => v !== null)
  const sumOfParts = parts.length > 0 ? roundTo(parts.reduce((a, b) => a + b, 0), 2) : null
  const grandTotal = num(q.grandTotal) ?? sumOfParts
  const batteryAmount = q.hasBattery ? (num(q.batteryAmount) ?? 0) : 0

  const perWatt = (amount: number | null) =>
    amount !== null && panelKWp !== null && panelKWp > 0 ? roundTo(amount / (panelKWp * 1000), 1) : null

  return {
    panelKWp,
    grandTotal,
    sumOfParts,
    pricePerWatt: perWatt(grandTotal),
    pricePerWattExBattery: q.hasBattery && num(q.batteryAmount) === null ? null : perWatt(grandTotal === null ? null : grandTotal - batteryAmount),
    batteryKWh: q.hasBattery ? num(q.batteryKWh) : null,
    inverterKW: num(q.inverterKW),
  }
}

export function analyzeQuote(q: Quote, ctx: QuoteContext): QuoteAnalysis {
  const T = REVIEW_THRESHOLDS
  const s = summarizeQuote(q)
  const f: Finding[] = []
  const add = (code: FindingCode, severity: Severity, params?: Finding['params']) => f.push({ code, severity, params })

  // --- Arithmetic
  const total = num(q.grandTotal)
  if (total !== null && s.sumOfParts !== null) {
    const diff = Math.abs(total - s.sumOfParts)
    if (diff > Math.max(T.totalToleranceRs, (total * T.totalTolerancePct) / 100)) {
      add('total_mismatch', 'important', { total, sum: s.sumOfParts, diff: roundTo(diff, 0) })
    }
  }
  const qty = num(q.panelQty)
  const rate = num(q.panelRate)
  const amount = num(q.panelAmount)
  if (qty !== null && rate !== null && amount !== null && Math.abs(qty * rate - amount) > T.lineToleranceRs) {
    add('panel_line_math', 'question', { qty, rate, expected: roundTo(qty * rate, 0), amount })
  }

  // --- Size
  const watt = num(q.panelWatt)
  const stated = num(q.statedSystemKW)
  if (watt === null || qty === null) add('panel_size_missing', 'important')
  else if (stated !== null && stated > 0 && s.panelKWp !== null && pct(s.panelKWp, stated) > T.sizeTolerancePct) {
    add('size_mismatch', 'question', { stated, computed: s.panelKWp })
  }

  // --- 2026 rules
  const eligiblePhase = ctx.connectionPhase !== null && ctx.rule.eligiblePhases.includes(ctx.connectionPhase)
  if (q.netBillingPromised && ctx.connectionPhase !== null && !eligiblePhase) add('net_billing_single_phase', 'important')
  if (s.panelKWp !== null && ctx.sanctionedLoadKW !== null && s.panelKWp > ctx.sanctionedLoadKW * ctx.rule.maxSystemVsSanctionedLoad) {
    add('above_sanctioned_load', 'important', { kwp: s.panelKWp, load: ctx.sanctionedLoadKW })
  }
  if (q.netBillingPromised && q.netBillingPaperworkIncluded === 'unknown') add('net_billing_paperwork_unknown', 'question')

  // --- Equipment details
  const inv = s.inverterKW
  if (s.panelKWp !== null && inv !== null && inv > 0 && s.panelKWp / inv > T.dcAcRatio) {
    add('dc_ac_ratio_high', 'question', { kwp: s.panelKWp, inverter: inv, ratio: roundTo(s.panelKWp / inv, 2) })
  }
  if (q.panelOrEquivalent) add('panel_or_equivalent', 'important')
  if (!q.panelBrand.trim()) add('panel_brand_missing', 'important')
  if (!q.panelModel.trim()) add('panel_model_missing', 'question')
  if (!q.inverterBrand.trim()) add('inverter_brand_missing', 'important')
  if (!q.inverterModel.trim()) add('inverter_model_missing', 'question')
  if (q.inverterPhase === 'unknown') add('inverter_phase_unknown', 'question')
  if (q.hasBattery && (!q.batteryBrand.trim() || !q.batteryModel.trim() || num(q.batteryKWh) === null)) {
    add('battery_details_missing', 'question')
  }
  // A battery from another brand may not "talk" to the inverter (BMS communication) — ask.
  const bb = q.batteryBrand.trim().toLowerCase()
  const ib = q.inverterBrand.trim().toLowerCase()
  if (q.hasBattery && bb && ib && bb !== ib) {
    add('battery_inverter_brand_differs', 'question', { battery: q.batteryBrand.trim(), inverter: q.inverterBrand.trim() })
  }

  // --- Warranties
  const warranties: [WarrantyPart, string][] = [
    ['panel_product', q.panelProductWarranty],
    ['panel_performance', q.panelPerformanceWarranty],
    ['inverter', q.inverterWarranty],
  ]
  if (q.hasBattery) warranties.push(['battery', q.batteryWarranty])
  for (const [part, text] of warranties) {
    const w = parseWarranty(text)
    if (w.kind === 'empty') add('warranty_missing', 'question', { part })
    else if (w.kind === 'range') add('warranty_range', 'question', { part, min: w.min, max: w.max })
    else if (w.kind === 'unclear') add('warranty_unclear', 'question', { part })
  }

  // --- Workmanship & materials
  if (!q.structureDetails.trim()) add('structure_details_missing', 'question')
  if (!q.cableLengthStated) add('cable_length_missing', 'question')
  if (!q.breakerBrandsStated) add('breaker_brands_missing', 'question')
  if (q.earthingIncluded !== 'yes') add('earthing_missing', 'important')

  // --- Commercial terms
  const advance = num(q.advancePct)
  if (advance !== null && advance > T.advancePct) add('advance_high', 'important', { pct: advance })
  if (!q.validUntil) add('validity_missing', 'question')
  else if (q.validUntil < ctx.today) add('validity_expired', 'important', { date: q.validUntil })
  if (q.priceMayChange) add('price_may_change', 'important')
  const afterSales = num(q.afterSalesMonths)
  if (afterSales !== null && afterSales < T.afterSalesMonths) add('after_sales_short', 'question', { months: afterSales })
  if (num(q.workmanshipWarrantyYears) === null) add('workmanship_missing', 'question')

  // --- Compared with the calculator
  if (ctx.suggestedKWp !== null && ctx.suggestedKWp > 0 && s.panelKWp !== null && pct(s.panelKWp, ctx.suggestedKWp) > T.calculatorDifferencePct) {
    add('size_vs_calculator', 'question', { kwp: s.panelKWp, suggested: ctx.suggestedKWp })
  }

  // Important first, then questions; order inside each group stays as above.
  f.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'important' ? -1 : 1))
  return { summary: s, findings: f }
}

// ---------------------------------------------------------------- storage
export const QUOTES_STORAGE_KEY = 'solar-faisla:quotes:v1'
export const MAX_QUOTES = 3

/** Rebuilds quotes from storage, keeping only known fields of the right type. */
export function restoreQuotes(raw: string | null): Quote[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.slice(0, MAX_QUOTES).flatMap((item, i) => {
      if (!item || typeof item !== 'object') return []
      const o = item as Record<string, unknown>
      const base = emptyQuote(typeof o.id === 'string' ? o.id.slice(0, 40) : `q${i + 1}`, '')
      const out: Record<string, unknown> = { ...base }
      for (const [key, def] of Object.entries(base)) {
        const v = o[key]
        if (typeof def === 'string' && typeof v === 'string') out[key] = v.slice(0, 200)
        if (typeof def === 'boolean' && typeof v === 'boolean') out[key] = v
      }
      if (!['single', 'three', 'unknown'].includes(String(out.inverterPhase))) out.inverterPhase = 'unknown'
      for (const k of ['earthingIncluded', 'netBillingPaperworkIncluded']) {
        if (!['yes', 'no', 'unknown'].includes(String(out[k]))) out[k] = 'unknown'
      }
      return [out as unknown as Quote]
    })
  } catch {
    return []
  }
}
