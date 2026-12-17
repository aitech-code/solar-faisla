/*
  Bill Reader: turns what the vision model read from a bill photo into
  calculator inputs, and refuses anything it cannot trust.
  The model only READS; every number is checked here before use, and the
  person confirms the result on screen before it fills the calculator.
*/
import { MAX_MONTHLY_KWH, MONTHS_IN_YEAR } from '../engine/consumption'

export const BILL_PROMPT = `You read Pakistani electricity bills (PESCO, LESCO, IESCO, MEPCO, FESCO, GEPCO, HESCO, SEPCO, QESCO, TESCO, K-Electric).
Look at the photo and return ONLY a JSON object with these keys:
{
  "isElectricityBill": true or false,
  "company": short company name or null,
  "billMonth": "YYYY-MM" of the bill or null,
  "history": [{"month": "Jan".."Dec", "year": 4-digit year or null, "units": number}],
  "currentUnits": number or null,
  "sanctionedLoadKW": number or null,
  "phase": "single" | "three" | null,
  "tariffCode": string or null,
  "totalBillRs": number or null
}
Rules: copy numbers exactly as printed; "history" is the monthly units table (usually the last 12 months) and includes the current month if it is printed there; never guess a value you cannot read clearly, use null or leave it out; do not include names, addresses, reference or account numbers.`

const MONTH_INDEX: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
}

export interface BillReading {
  ok: boolean
  /** January..December; null where the bill did not show that month. */
  months: (number | null)[]
  knownMonths: number
  sanctionedLoadKW: number | null
  phase: 'single' | 'three' | null
  company: string | null
  billMonth: string | null
  warnings: BillWarning[]
}

export type BillWarning = 'not_a_bill' | 'no_history' | 'few_months' | 'value_dropped' | 'load_dropped' | 'duplicate_month'

const toNumber = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string') {
    const n = Number(v.replace(/[,\s]/g, ''))
    return Number.isFinite(n) && v.trim() !== '' ? n : null
  }
  return null
}

export function normalizeBillReading(raw: unknown): BillReading {
  const months: (number | null)[] = Array(MONTHS_IN_YEAR).fill(null)
  const years: (number | null)[] = Array(MONTHS_IN_YEAR).fill(null)
  const warnings = new Set<BillWarning>()
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>

  if (r.isElectricityBill === false) warnings.add('not_a_bill')

  const history = Array.isArray(r.history) ? r.history : []
  for (const item of history) {
    if (!item || typeof item !== 'object') continue
    const h = item as Record<string, unknown>
    const key = String(h.month ?? '').trim().toLowerCase().slice(0, 4)
    const idx = MONTH_INDEX[key] ?? MONTH_INDEX[key.slice(0, 3)]
    const units = toNumber(h.units)
    if (idx === undefined || units === null) continue
    if (units < 0 || units > MAX_MONTHLY_KWH || !Number.isInteger(units)) {
      warnings.add('value_dropped')
      continue
    }
    const year = toNumber(h.year)
    if (months[idx] !== null) {
      warnings.add('duplicate_month')
      // Keep the most recent year when the table repeats a month.
      if (year === null || (years[idx] !== null && year <= (years[idx] as number))) continue
    }
    months[idx] = units
    years[idx] = year
  }

  const knownMonths = months.filter((m) => m !== null).length
  if (knownMonths === 0) warnings.add('no_history')
  else if (knownMonths < 6) warnings.add('few_months')

  let sanctionedLoadKW = toNumber(r.sanctionedLoadKW)
  if (sanctionedLoadKW !== null && (sanctionedLoadKW <= 0 || sanctionedLoadKW > 500)) {
    sanctionedLoadKW = null
    warnings.add('load_dropped')
  }
  const phase = r.phase === 'single' || r.phase === 'three' ? r.phase : null
  const company = typeof r.company === 'string' && r.company.trim() ? r.company.trim().slice(0, 40) : null
  const billMonth = typeof r.billMonth === 'string' && /^\d{4}-\d{2}$/.test(r.billMonth) ? r.billMonth : null

  return {
    ok: !warnings.has('not_a_bill') && knownMonths > 0,
    months,
    knownMonths,
    sanctionedLoadKW,
    phase,
    company,
    billMonth,
    warnings: [...warnings],
  }
}
