import { describe, expect, it } from 'vitest'
import { PESCO_RESIDENTIAL_FEB_2026 as T } from '../data/tariffs'
import { baseMonthlyBill, calibrationFactor, type BillingOptions } from './billing'
import { monthlyBalance } from './energyBalance'
import { runScenario, type FinanceSettings, type ScenarioInput } from './finance'

const unprotected3kW: BillingOptions = { category: 'unprotected', sanctionedLoadKW: 3, phase: 'single', peakShare: 0.2 }

describe('baseMonthlyBill — hand-checked against S.R.O. 279(I)/2026', () => {
  it('unprotected 250 units, 3 kW: 250 × 33.10 + 350 × 3 = 8,275 + 1,050', () => {
    expect(baseMonthlyBill(250, unprotected3kW, T)).toMatchObject({ energyRs: 8275, fixedRs: 1050, totalRs: 9325, appliedCategory: 'unprotected' })
  })
  it('unprotected: ALL units at the slab reached (no slab benefit): 101 units × 28.91', () => {
    expect(baseMonthlyBill(101, unprotected3kW, T).energyRs).toBe(2919.91)
    expect(baseMonthlyBill(100, unprotected3kW, T).energyRs).toBe(2244) // 100 × 22.44, fixed 275/kW
    expect(baseMonthlyBill(100, unprotected3kW, T).fixedRs).toBe(825)
  })
  it('unprotected above 700 units: 47.20 and Rs 675/kW', () => {
    expect(baseMonthlyBill(800, unprotected3kW, T)).toMatchObject({ energyRs: 37760, fixedRs: 2025 })
  })
  it('protected 150 units, 2 kW: one previous slab benefit → 100 × 10.54 + 50 × 13.01 + 300 × 2', () => {
    const r = baseMonthlyBill(150, { ...unprotected3kW, category: 'protected', sanctionedLoadKW: 2 }, T)
    expect(r).toMatchObject({ energyRs: 1704.5, fixedRs: 600, totalRs: 2304.5, appliedCategory: 'protected' })
  })
  it('protected 80 units: 80 × 10.54 + 200 × 2', () => {
    expect(baseMonthlyBill(80, { ...unprotected3kW, category: 'protected', sanctionedLoadKW: 2 }, T).totalRs).toBe(1243.2)
  })
  it('protected consumer above 200 units is billed as unprotected and flagged', () => {
    const r = baseMonthlyBill(250, { ...unprotected3kW, category: 'protected' }, T)
    expect(r).toMatchObject({ totalRs: 9325, appliedCategory: 'unprotected', exceededCategory: true })
  })
  it('lifeline: 40 × 3.95 = 158; tiny use pays the minimum (Rs 75 single-phase, Rs 150 three-phase)', () => {
    const life = { ...unprotected3kW, category: 'lifeline' as const }
    expect(baseMonthlyBill(40, life, T).totalRs).toBe(158)
    expect(baseMonthlyBill(10, life, T).totalRs).toBe(75)
    expect(baseMonthlyBill(10, { ...life, phase: 'three' }, T).totalRs).toBe(150)
    expect(baseMonthlyBill(80, life, T).totalRs).toBe(619.2) // 80 × 7.74, no slab benefit
  })
  it('time-of-use (≥ 5 kW): 600 units, 20% peak → 120 × 46.85 + 480 × 34.53; fixed 675 × 50% × 6 kW', () => {
    const r = baseMonthlyBill(600, { ...unprotected3kW, sanctionedLoadKW: 6 }, T)
    expect(r).toMatchObject({ energyRs: 22196.4, fixedRs: 2025, appliedCategory: 'tou' })
  })
  it('zero units still pays the fixed charge of the first slab', () => {
    expect(baseMonthlyBill(0, unprotected3kW, T)).toMatchObject({ energyRs: 0, fixedRs: 825 })
  })
  it('rejects impossible input', () => {
    expect(() => baseMonthlyBill(-1, unprotected3kW, T)).toThrow(RangeError)
    expect(() => baseMonthlyBill(100, { ...unprotected3kW, sanctionedLoadKW: 0 }, T)).toThrow(RangeError)
  })
})

describe('calibrationFactor', () => {
  it('real bill ÷ tariff-only bill (9,325 → 11,190 gives 1.2)', () => {
    expect(calibrationFactor(250, 11190, unprotected3kW, T)).toEqual({ ok: true, factor: 1.2 })
  })
  it('refuses factors that must be typing mistakes', () => {
    expect(calibrationFactor(250, 5000, unprotected3kW, T)).toEqual({ ok: false, reason: 'out_of_range' })
    expect(calibrationFactor(250, 50000, unprotected3kW, T)).toEqual({ ok: false, reason: 'out_of_range' })
  })
})

describe('monthlyBalance', () => {
  const twelve = (v: number) => Array(12).fill(v)
  it('no battery: 300 use, 400 solar, half in daytime → self-use 150, export 250, import 150', () => {
    const m = monthlyBalance(twelve(300), twelve(400), { daytimeShare: 0.5, batteryUsableKWh: 0, batteryEfficiency: 0.9 })[3]
    expect(m).toMatchObject({ selfUse: 150, charge: 0, discharge: 0, export: 250, import: 150 })
  })
  it('battery 5 kWh in a 30-day month: charge limited by night use (150 ÷ 0.9 > 150 kWh capacity)', () => {
    const m = monthlyBalance(twelve(300), twelve(400), { daytimeShare: 0.5, batteryUsableKWh: 5, batteryEfficiency: 0.9 })[3] // April, 30 days
    expect(m.charge).toBe(150) // min(250 surplus, 5 × 30, 166.7)
    expect(m.discharge).toBe(135)
    expect(m.export).toBe(100)
    expect(m.import).toBeCloseTo(15, 9)
  })
  it('invariants hold for many random cases', () => {
    for (let k = 0; k < 200; k++) {
      const load = Array.from({ length: 12 }, () => Math.random() * 1000)
      const gen = Array.from({ length: 12 }, () => Math.random() * 1000)
      const s = { daytimeShare: Math.random(), batteryUsableKWh: Math.random() * 15, batteryEfficiency: 0.5 + Math.random() * 0.5 }
      for (const m of monthlyBalance(load, gen, s)) {
        expect(m.selfUse + m.discharge + m.import).toBeCloseTo(m.load, 6)
        expect(m.selfUse + m.charge + m.export).toBeCloseTo(m.generation, 6)
        for (const v of [m.selfUse, m.charge, m.discharge, m.export, m.import]) expect(v).toBeGreaterThanOrEqual(-1e-9)
      }
    }
  })
})

describe('runScenario — hand-checked', () => {
  // 250 units every month, 2 kWp, FICTIONAL flat yield 100 kWh/kWp/month → 200 kWh solar.
  // Daytime 125 → self-use 125, export 75, import 125.
  const load = Array(12).fill(250)
  const settings: FinanceSettings = {
    billing: unprotected3kW,
    calibrationFactor: 1,
    exportRatePerKWh: 10,
    balance: { daytimeShare: 0.5, batteryEfficiency: 0.9 },
    monthlyYield: Array(12).fill(100),
    extraShadingLossPct: 0,
    years: 20,
    degradationPct: 0,
    priceIncreasePct: 0,
  }
  const netBilling: ScenarioInput = { systemKWp: 2, batteryUsableKWh: 0, costRs: 400000, regime: 'net_billing' }

  it('net billing: 9,325 → (125 × 28.91 + 900) − 75 × 10 = 3,764 per month', () => {
    const r = runScenario(load, netBilling, settings, T)
    expect(r.months[0]).toMatchObject({ billWithout: 9325, importBill: 4514, exportCredit: 750, billWith: 3764 })
    expect(r.year1BillWithout).toBe(111900)
    expect(r.year1BillWith).toBe(45168)
    expect(r.year1Savings).toBe(66732)
    expect(r.simplePaybackYears).toBe(6) // 400,000 / 66,732 = 5.99
    expect(r.paybackYears).toBe(6)
    expect(r.totalSavings).toBe(66732 * 20)
    expect(r.netGain).toBe(66732 * 20 - 400000)
  })
  it('no export: surplus is lost, so savings are lower (9,325 − 4,514)', () => {
    const r = runScenario(load, { ...netBilling, regime: 'no_export' }, settings, T)
    expect(r.months[0].billWith).toBe(4514)
    expect(r.year1Savings).toBe(57732)
    expect(r.year1WastedKWh).toBe(900)
  })
  it('calibration factor scales bills (taxes etc.) but not the export credit', () => {
    const r = runScenario(load, netBilling, { ...settings, calibrationFactor: 1.2 }, T)
    expect(r.months[0].billWithout).toBe(11190)
    expect(r.months[0].importBill).toBe(5417) // 4,513.75 × 1.2 = 5,416.5
    expect(r.months[0].exportCredit).toBe(750)
  })
  it('degradation lowers savings every year; price rises raise them', () => {
    const d = runScenario(load, netBilling, { ...settings, degradationPct: 0.5 }, T).yearlySavings
    expect(d[19]).toBeLessThan(d[0])
    const p = runScenario(load, netBilling, { ...settings, priceIncreasePct: 5 }, T).yearlySavings
    expect(p[19]).toBeGreaterThan(p[0])
  })
  it('no cost → no payback; savings that never repay → null', () => {
    expect(runScenario(load, { ...netBilling, costRs: null }, settings, T).paybackYears).toBeNull()
    expect(runScenario(load, { ...netBilling, costRs: 1e9 }, settings, T).paybackYears).toBeNull()
  })
  it('time-of-use: units bought with solar are charged as peak first (peak is in the evening)', () => {
    // 6 kW → ToU. Use 600/month, 20% peak = 120 peak units. Flat yield 100, 2 kWp → 200 solar, 300 day load
    // → self-use 200, import 400 → peak 120 at 46.85 + 280 at 34.53 = 5,622 + 9,668.4; fixed 675 × 3 = 2,025.
    const tou = { ...settings, billing: { ...unprotected3kW, sanctionedLoadKW: 6 } }
    const r = runScenario(Array(12).fill(600), { ...netBilling, regime: 'no_export' }, tou, T)
    expect(r.months[0].import).toBe(400)
    expect(r.months[0].importBill).toBe(17315) // 5,622 + 9,668.4 + 2,025 = 17,315.4
  })
  it('peakUnits never exceeds the units billed', () => {
    const b = baseMonthlyBill(50, { ...unprotected3kW, sanctionedLoadKW: 6, peakUnits: 120 }, T)
    expect(b.energyRs).toBe(2342.5) // 50 × 46.85
  })
  it('zero-size system saves nothing', () => {
    expect(runScenario(load, { ...netBilling, systemKWp: 0 }, settings, T).year1Savings).toBe(0)
  })
})
