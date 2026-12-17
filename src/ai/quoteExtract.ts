/*
  Quote Reader: maps what the model read from an installer's quotation onto
  the app's Quote form. The model only extracts; the existing rule engine
  (engine/quotes.ts) does every check, and the person reviews the form.
*/
import { emptyQuote, type Quote, type TriState } from '../engine/quotes'

export const QUOTE_PROMPT = `You read solar installation quotations from Pakistan (photos or pasted text).
Return ONLY a JSON object with these keys (use null when the quotation does not say it; never guess):
{
  "isSolarQuotation": true or false,
  "quoteDate": "YYYY-MM-DD" or null, "validUntil": "YYYY-MM-DD" or null,
  "statedSystemKW": number or null, "grandTotalRs": number or null,
  "panel": {"brand": string|null, "model": string|null, "watt": number|null, "qty": number|null, "rateRs": number|null, "amountRs": number|null, "orEquivalent": true|false, "productWarrantyYears": string|null, "performanceWarrantyYears": string|null},
  "inverter": {"brand": string|null, "model": string|null, "kW": number|null, "phase": "single"|"three"|null, "warrantyYears": string|null, "amountRs": number|null},
  "battery": {"included": true|false, "brand": string|null, "model": string|null, "kWh": number|null, "warrantyYears": string|null, "amountRs": number|null},
  "structure": {"details": string|null, "amountRs": number|null},
  "electricalAmountRs": number|null, "cableLengthStated": true|false, "breakerBrandsStated": true|false,
  "earthing": "yes"|"no"|null, "earthingAmountRs": number|null,
  "installationAmountRs": number|null, "otherAmountRs": number|null,
  "netBillingMentioned": true|false, "netBillingPaperworkIncluded": "yes"|"no"|null,
  "advancePct": number|null, "afterSalesMonths": number|null, "workmanshipWarrantyYears": number|null,
  "priceMayChange": true|false
}
Warranty values may be ranges like "10-12". Copy numbers exactly; Rs amounts without commas. Do not include company names of the installer, people's names, phone numbers, addresses or bank details.`

const str = (v: unknown, max = 60): string => {
  if (v === null || v === undefined) return ''
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  if (typeof v === 'string') return v.replace(/[\r\n]+/g, ' ').trim().slice(0, max)
  return ''
}
/** Numbers only (no names or phone numbers can slip into numeric fields). */
const numStr = (v: unknown, min = 0, max = 1e9): string => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/[,\s]/g, '')) : NaN
  return Number.isFinite(n) && n >= min && n <= max ? String(n) : ''
}
const warrantyStr = (v: unknown): string => {
  const s = str(v, 12)
  return /^\d{1,2}(\.\d)?(\s*[-–]\s*\d{1,2})?$/.test(s) ? s.replace(/\s*[–]\s*/, '-') : ''
}
const date = (v: unknown): string => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')
const tri = (v: unknown): TriState => (v === 'yes' || v === 'no' ? v : 'unknown')
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})

export interface QuoteReading {
  ok: boolean
  quote: Quote
  filledFields: number
}

export function normalizeQuoteReading(raw: unknown, id: string, label: string): QuoteReading {
  const r = obj(raw)
  const p = obj(r.panel)
  const inv = obj(r.inverter)
  const b = obj(r.battery)
  const st = obj(r.structure)
  const q: Quote = {
    ...emptyQuote(id, label),
    quoteDate: date(r.quoteDate),
    validUntil: date(r.validUntil),
    statedSystemKW: numStr(r.statedSystemKW, 0.1, 1000),
    grandTotal: numStr(r.grandTotalRs, 1000, 1e9),
    panelBrand: str(p.brand, 40),
    panelModel: str(p.model, 40),
    panelWatt: numStr(p.watt, 50, 1000),
    panelQty: numStr(p.qty, 1, 5000),
    panelRate: numStr(p.rateRs, 1, 1e7),
    panelAmount: numStr(p.amountRs, 1, 1e9),
    panelOrEquivalent: p.orEquivalent === true,
    panelProductWarranty: warrantyStr(p.productWarrantyYears),
    panelPerformanceWarranty: warrantyStr(p.performanceWarrantyYears),
    inverterBrand: str(inv.brand, 40),
    inverterModel: str(inv.model, 40),
    inverterKW: numStr(inv.kW, 0.1, 1000),
    inverterPhase: inv.phase === 'single' || inv.phase === 'three' ? inv.phase : 'unknown',
    inverterWarranty: warrantyStr(inv.warrantyYears),
    inverterAmount: numStr(inv.amountRs, 1, 1e9),
    hasBattery: b.included === true,
    batteryBrand: str(b.brand, 40),
    batteryModel: str(b.model, 40),
    batteryKWh: numStr(b.kWh, 0.1, 1000),
    batteryWarranty: warrantyStr(b.warrantyYears),
    batteryAmount: numStr(b.amountRs, 1, 1e9),
    structureDetails: str(st.details, 120),
    structureAmount: numStr(st.amountRs, 1, 1e9),
    electricalAmount: numStr(r.electricalAmountRs, 1, 1e9),
    cableLengthStated: r.cableLengthStated === true,
    breakerBrandsStated: r.breakerBrandsStated === true,
    earthingIncluded: tri(r.earthing),
    earthingAmount: numStr(r.earthingAmountRs, 1, 1e9),
    installationAmount: numStr(r.installationAmountRs, 1, 1e9),
    otherAmount: numStr(r.otherAmountRs, 1, 1e9),
    netBillingPromised: r.netBillingMentioned === true,
    netBillingPaperworkIncluded: tri(r.netBillingPaperworkIncluded),
    advancePct: numStr(r.advancePct, 0, 100),
    afterSalesMonths: numStr(r.afterSalesMonths, 0, 600),
    workmanshipWarrantyYears: numStr(r.workmanshipWarrantyYears, 0, 50),
    priceMayChange: r.priceMayChange === true,
  }
  const blank = emptyQuote(id, label)
  const filledFields = (Object.keys(q) as (keyof Quote)[]).filter((k) => q[k] !== blank[k]).length
  return { ok: r.isSolarQuotation !== false && filledFields >= 3, quote: q, filledFields }
}
