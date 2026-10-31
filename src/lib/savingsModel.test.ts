import { describe, expect, it } from 'vitest'
import { PESCO_RESIDENTIAL_FEB_2026 as T } from '../data/tariffs'
import type { SolarResource } from '../data/solarResource'
import { analyzeConsumption } from '../engine/consumption'
import { runScenario } from '../engine/finance'
import { emptyQuote } from '../engine/quotes'
import { DEFAULT_FORM } from './calculatorForm'
import { DEFAULT_FINANCE_FORM } from './financeForm'
import { buildSavings, type House } from './savingsModel'

// FICTIONAL flat solar data (100 kWh/kWp every month).
const solar = { monthlyKWhPerKWp: Array(12).fill(100) } as unknown as SolarResource
const consumption = analyzeConsumption(Array(12).fill(250))
const house: House = {
  calcForm: DEFAULT_FORM,
  solar,
  consumption: consumption.ok ? consumption.value : null,
  sizing: { systemKWp: 2 } as House['sizing'],
  sanctionedLoadKW: 3,
  phase: 'three',
  shadingPct: 0,
}
const labels = { calc: 'Calc', quote: (n: number) => `Q${n}` }

describe('buildSavings (shared by Savings page and Report)', () => {
  it('gives exactly the engine result for the calculator system (hand-checked case: Rs 66,732/yr)', () => {
    const m = buildSavings({ house, quotes: [], form: DEFAULT_FINANCE_FORM, tariff: T, exportRate: 10, labels })
    const direct = runScenario(Array(12).fill(250), { systemKWp: 2, batteryUsableKWh: 0, costRs: null, regime: 'net_billing' }, {
      billing: { sanctionedLoadKW: 3, phase: 'three', category: 'unprotected', peakShare: 0.2 },
      calibrationFactor: 1,
      exportRatePerKWh: 10,
      balance: { daytimeShare: 0.5, batteryEfficiency: 0.9 },
      monthlyYield: Array(12).fill(100),
      extraShadingLossPct: 0,
      years: 20,
      degradationPct: 0.5,
      priceIncreasePct: 0,
    }, T)
    expect(m.rows[0].result).toEqual(direct)
    expect(m.rows[0].result.year1Savings).toBe(66732) // same as the hand-checked engine test
  })
  it('a quotation larger than the sanctioned load is calculated without export', () => {
    const q = { ...emptyQuote('q', ''), panelWatt: '550', panelQty: '8', grandTotal: '500,000' } // 4.4 kWp > 3 kW
    const m = buildSavings({ house, quotes: [q], form: DEFAULT_FINANCE_FORM, tariff: T, exportRate: 10, labels })
    expect(m.rows[1]).toMatchObject({ label: 'Q1', kWp: 4.4, overLoad: true, exportsPaid: false, cost: 500000 })
  })
  it('lists what is missing instead of guessing', () => {
    const m = buildSavings({ house: { ...house, consumption: null, sanctionedLoadKW: null }, quotes: [], form: DEFAULT_FINANCE_FORM, tariff: T, exportRate: 10, labels })
    expect(m.missing).toEqual(['fin_need_units', 'fin_need_load'])
    expect(m.rows).toEqual([])
  })
})
