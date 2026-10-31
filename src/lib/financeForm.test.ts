import { describe, expect, it } from 'vitest'
import { PESCO_RESIDENTIAL_FEB_2026 as T } from '../data/tariffs'
import { DEFAULT_FINANCE_FORM, parseFinanceForm, restoreFinanceForm } from './financeForm'

const base = { sanctionedLoadKW: 4, phase: 'three' as const }

describe('parseFinanceForm — bill calibration', () => {
  it('330 units and Rs 500 is rejected, with the expected range (13,632 × 1 to × 2.5)', () => {
    // 330 × 36.46 + 400 × 4 = 13,631.8
    const p = parseFinanceForm({ ...DEFAULT_FINANCE_FORM, calUnits: '330', calBill: '500' }, base, T)
    expect(p.calibration).toEqual({ status: 'invalid', expectedRange: [13632, 34080] })
    expect(p.errors.calibration).toBe(true)
  })
  it('330 units and Rs 16,500 gives a factor of 1.21', () => {
    const p = parseFinanceForm({ ...DEFAULT_FINANCE_FORM, calUnits: '330', calBill: '16,500' }, base, T)
    expect(p.calibration).toEqual({ status: 'ok', factor: 1.21 })
  })
  it('only one of the two fields filled → invalid without a range', () => {
    expect(parseFinanceForm({ ...DEFAULT_FINANCE_FORM, calUnits: '330' }, base, T).calibration).toEqual({ status: 'invalid', expectedRange: null })
  })
  it('both empty → none; bad assumption values are flagged', () => {
    const p = parseFinanceForm({ ...DEFAULT_FINANCE_FORM, years: '2.5', exportRate: 'abc' }, base, T)
    expect(p.calibration).toEqual({ status: 'none' })
    expect(p.errors).toMatchObject({ years: true, exportRate: true })
  })
})

describe('restoreFinanceForm', () => {
  it('ignores broken or odd data', () => {
    expect(restoreFinanceForm('{bad')).toEqual(DEFAULT_FINANCE_FORM)
    expect(restoreFinanceForm(JSON.stringify({ category: 'hack', exportRate: 11 })).category).toBe('unprotected')
    expect(restoreFinanceForm(JSON.stringify({ category: 'protected', exportRate: '11' }))).toMatchObject({ category: 'protected', exportRate: '11' })
  })
})
