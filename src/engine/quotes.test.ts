import { describe, expect, it } from 'vitest'
import { NEPRA_PROSUMER_2026 } from '../data/regulations'
import { analyzeQuote, emptyQuote, parseWarranty, restoreQuotes, summarizeQuote, type Quote, type QuoteContext } from './quotes'

/*
  QUOTE A: a REAL quotation (8.2 kW hybrid, KP, 2026) entered exactly as written,
  with the client, supplier, phone and bank details REMOVED. Used only to test
  that the checks work on how real quotes are written.
*/
const QUOTE_A: Quote = {
  ...emptyQuote('a', 'Quote A (real, anonymised)'),
  quoteDate: '',
  validUntil: '2026-04-04',
  statedSystemKW: '8.2',
  grandTotal: '980,295',
  panelBrand: 'JA Solar',
  panelModel: '',
  panelWatt: '590',
  panelQty: '14',
  panelRate: '24,338',
  panelAmount: '340,725',
  panelOrEquivalent: true,
  panelProductWarranty: '12',
  panelPerformanceWarranty: '20',
  inverterBrand: 'Solax',
  inverterModel: 'PV 9000',
  inverterKW: '6',
  inverterPhase: 'unknown',
  inverterWarranty: '5',
  inverterAmount: '228,000',
  hasBattery: true,
  batteryBrand: 'Solax',
  batteryModel: '',
  batteryKWh: '5.12',
  batteryWarranty: '3-5',
  batteryAmount: '216,000',
  structureDetails: 'Standard L-2 (7 nos)',
  structureAmount: '29,400',
  electricalAmount: '85,000',
  cableLengthStated: false,
  breakerBrandsStated: false,
  earthingIncluded: 'yes',
  earthingAmount: '44,000',
  installationAmount: '37,170',
  netBillingPromised: true,
  netBillingPaperworkIncluded: 'unknown',
  advancePct: '90',
  afterSalesMonths: '3',
  workmanshipWarrantyYears: '',
  priceMayChange: true,
}

/* QUOTE B: the same supplier's larger REAL option (10.6 kW), anonymised the same way. */
const QUOTE_B: Quote = {
  ...QUOTE_A,
  id: 'b',
  label: 'Quote B (real, anonymised)',
  statedSystemKW: '10.6',
  grandTotal: '1,240,665',
  panelQty: '18',
  panelAmount: '438,075',
  inverterBrand: 'Solis',
  inverterModel: 'PV 12000',
  inverterKW: '8',
  inverterAmount: '345,000',
  structureDetails: 'Standard L-2 (9 nos)',
  structureAmount: '37,800',
  electricalAmount: '112,000',
  installationAmount: '47,790',
}

const ctx: QuoteContext = {
  today: '2026-10-30',
  rule: NEPRA_PROSUMER_2026,
  connectionPhase: null,
  sanctionedLoadKW: null,
  suggestedKWp: null,
}

const codes = (q: Quote, c: QuoteContext = ctx) => analyzeQuote(q, c).findings.map((f) => f.code)

describe('parseWarranty', () => {
  it('reads years, ranges and words', () => {
    expect(parseWarranty('12')).toEqual({ kind: 'years', years: 12 })
    expect(parseWarranty('10 years')).toEqual({ kind: 'years', years: 10 })
    expect(parseWarranty('3-5')).toEqual({ kind: 'range', min: 3, max: 5 })
    expect(parseWarranty('3–5 years')).toEqual({ kind: 'range', min: 3, max: 5 })
    expect(parseWarranty('5 to 3')).toEqual({ kind: 'range', min: 3, max: 5 })
    expect(parseWarranty('')).toEqual({ kind: 'empty' })
    expect(parseWarranty('as per company policy')).toEqual({ kind: 'unclear' })
  })
})

describe('Quote A (real, anonymised) — hand-checked', () => {
  it('summary: 14 × 590 W = 8.26 kWp; Rs 980,295 → Rs 118.7/W, Rs 92.5/W without battery', () => {
    const s = summarizeQuote(QUOTE_A)
    expect(s.panelKWp).toBe(8.26)
    expect(s.sumOfParts).toBe(980295) // the line items add up exactly
    expect(s.pricePerWatt).toBe(118.7) // 980,295 / 8,260
    expect(s.pricePerWattExBattery).toBe(92.5) // 764,295 / 8,260
    expect(s.batteryKWh).toBe(5.12)
  })

  it('finds exactly the issues found when reviewing the quote by hand', () => {
    const found = codes(QUOTE_A)
    expect(found.sort()).toEqual(
      [
        // important
        'panel_or_equivalent',
        'advance_high',
        'validity_expired',
        'price_may_change',
        // questions
        'net_billing_paperwork_unknown',
        'dc_ac_ratio_high',
        'panel_model_missing',
        'inverter_phase_unknown',
        'battery_details_missing',
        'warranty_range',
        'cable_length_missing',
        'breaker_brands_missing',
        'after_sales_short',
        'workmanship_missing',
      ].sort(),
    )
  })

  it('does NOT flag small rounding (14 × 24,338 = 340,732 vs 340,725) or 8.26 vs 8.2 kW', () => {
    const found = codes(QUOTE_A)
    expect(found).not.toContain('panel_line_math')
    expect(found).not.toContain('size_mismatch')
    expect(found).not.toContain('total_mismatch')
  })

  it('gives the numbers behind each finding', () => {
    const f = analyzeQuote(QUOTE_A, ctx).findings
    expect(f.find((x) => x.code === 'dc_ac_ratio_high')?.params).toEqual({ kwp: 8.26, inverter: 6, ratio: 1.38 })
    expect(f.find((x) => x.code === 'warranty_range')?.params).toEqual({ part: 'battery', min: 3, max: 5 })
    expect(f.find((x) => x.code === 'advance_high')?.params).toEqual({ pct: 90 })
  })

  it('lists important findings first', () => {
    const sev = analyzeQuote(QUOTE_A, ctx).findings.map((x) => x.severity)
    expect(sev.indexOf('question')).toBeGreaterThan(sev.lastIndexOf('important'))
  })
})

describe('Quote B (real, anonymised) — hand-checked', () => {
  it('summary: 18 × 590 W = 10.62 kWp; Rs 1,240,665 → Rs 116.8/W, Rs 96.5/W without battery', () => {
    const s = summarizeQuote(QUOTE_B)
    expect(s.panelKWp).toBe(10.62)
    expect(s.sumOfParts).toBe(1240665) // line items add up exactly
    expect(s.pricePerWatt).toBe(116.8) // 1,240,665 / 10,620
    expect(s.pricePerWattExBattery).toBe(96.5) // 1,024,665 / 10,620
  })
  it('asks whether the Solax battery works with the Solis inverter', () => {
    const f = analyzeQuote(QUOTE_B, ctx).findings.find((x) => x.code === 'battery_inverter_brand_differs')
    expect(f?.params).toEqual({ battery: 'Solax', inverter: 'Solis' })
    expect(codes(QUOTE_A)).not.toContain('battery_inverter_brand_differs') // both Solax
  })
  it('panel/inverter ratio 10.62 / 8 = 1.33 is still worth a question', () => {
    expect(analyzeQuote(QUOTE_B, ctx).findings.find((x) => x.code === 'dc_ac_ratio_high')?.params?.ratio).toBe(1.33)
  })
  it('does not flag 18 × 24,338 = 438,084 vs 438,075 (rounding)', () => {
    expect(codes(QUOTE_B)).not.toContain('panel_line_math')
  })
})

describe('checks that depend on the customer (from the calculator)', () => {
  it('net billing promised on a single-phase connection', () => {
    expect(codes(QUOTE_A, { ...ctx, connectionPhase: 'single' })).toContain('net_billing_single_phase')
    expect(codes(QUOTE_A, { ...ctx, connectionPhase: 'three' })).not.toContain('net_billing_single_phase')
  })
  it('system larger than sanctioned load (reg 3(2))', () => {
    const f = analyzeQuote(QUOTE_A, { ...ctx, sanctionedLoadKW: 5 }).findings.find((x) => x.code === 'above_sanctioned_load')
    expect(f?.params).toEqual({ kwp: 8.26, load: 5 })
    expect(codes(QUOTE_A, { ...ctx, sanctionedLoadKW: 10 })).not.toContain('above_sanctioned_load')
  })
  it('much larger than the calculator suggestion', () => {
    expect(codes(QUOTE_A, { ...ctx, suggestedKWp: 3.3 })).toContain('size_vs_calculator')
    expect(codes(QUOTE_A, { ...ctx, suggestedKWp: 8 })).not.toContain('size_vs_calculator')
  })
})

describe('arithmetic checks', () => {
  it('flags a grand total that differs from the line items', () => {
    const f = analyzeQuote({ ...QUOTE_A, grandTotal: '1,000,000' }, ctx).findings.find((x) => x.code === 'total_mismatch')
    expect(f?.params).toEqual({ total: 1000000, sum: 980295, diff: 19705 })
  })
  it('flags panel quantity × rate that does not match the amount', () => {
    expect(codes({ ...QUOTE_A, panelRate: '25,000' })).toContain('panel_line_math')
  })
  it('flags stated size that does not match panels', () => {
    expect(codes({ ...QUOTE_A, statedSystemKW: '10' })).toContain('size_mismatch')
  })
  it('asks for panel size when wattage or count is missing', () => {
    expect(codes({ ...QUOTE_A, panelQty: '' })).toContain('panel_size_missing')
  })
})

describe('a complete, clear quote raises no questions', () => {
  it('FICTIONAL complete quote', () => {
    const good: Quote = {
      ...QUOTE_A,
      validUntil: '2026-12-31',
      panelModel: 'TEST-590',
      panelOrEquivalent: false,
      inverterKW: '8',
      inverterPhase: 'three',
      batteryModel: 'TEST-B',
      batteryWarranty: '10',
      cableLengthStated: true,
      breakerBrandsStated: true,
      netBillingPaperworkIncluded: 'yes',
      advancePct: '30',
      afterSalesMonths: '12',
      workmanshipWarrantyYears: '2',
      priceMayChange: false,
    }
    expect(codes(good, { ...ctx, connectionPhase: 'three', sanctionedLoadKW: 10, suggestedKWp: 8 })).toEqual([])
  })
})

describe('restoreQuotes', () => {
  it('handles broken storage', () => {
    expect(restoreQuotes(null)).toEqual([])
    expect(restoreQuotes('{oops')).toEqual([])
    expect(restoreQuotes('{"a":1}')).toEqual([])
  })
  it('keeps known fields, drops unknown ones and fixes bad choices', () => {
    const r = restoreQuotes(JSON.stringify([{ ...QUOTE_A, evil: '<script>', inverterPhase: 'x', hasBattery: 'yes' }]))
    expect(r).toHaveLength(1)
    expect(r[0].grandTotal).toBe('980,295')
    expect((r[0] as unknown as Record<string, unknown>).evil).toBeUndefined()
    expect(r[0].inverterPhase).toBe('unknown')
    expect(r[0].hasBattery).toBe(false) // not a boolean → default
  })
  it('keeps at most 3 quotes', () => {
    expect(restoreQuotes(JSON.stringify([QUOTE_A, QUOTE_A, QUOTE_A, QUOTE_A]))).toHaveLength(3)
  })
})
