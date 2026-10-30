import { describe, expect, it } from 'vitest'
import { NEPRA_PROSUMER_2026 } from '../data/regulations'
import { analyzeConsumption } from './consumption'
import { annualYield, monthlyGeneration } from './generation'
import { sizeSystem, type SizingInput } from './sizing'

// FICTIONAL test yield (kWh per kWp per month), chosen so the year adds up to exactly 1600.
const YIELD = [100, 110, 140, 150, 165, 160, 150, 145, 140, 130, 110, 100]

const base: SizingInput = {
  annualKWh: 4800,
  monthlyYield: YIELD,
  extraShadingLossPct: 0,
  targetCoveragePct: 100,
  panelWatt: 550,
  sanctionedLoadKW: 5,
  connectionPhase: 'three',
  roofAreaSqFt: null,
  sqFtPerKWp: 80,
  rule: NEPRA_PROSUMER_2026,
}

describe('analyzeConsumption', () => {
  it('adds up a full year (hand check: 12 × 400 = 4800)', () => {
    const r = analyzeConsumption(Array(12).fill(400))
    expect(r.ok && r.value.annualKWh).toBe(4800)
    expect(r.ok && r.value.averageMonthlyKWh).toBe(400)
    expect(r.ok && r.value.estimated.every((e) => !e)).toBe(true)
  })

  it('fills missing months with the average of known months and marks them', () => {
    // known: 6 months of 300 and 600 → average 450
    const units = [300, 300, 300, 600, 600, 600, null, null, null, null, null, null]
    const r = analyzeConsumption(units)
    if (!r.ok) throw new Error('expected ok')
    expect(r.value.knownMonths).toBe(6)
    expect(r.value.monthlyKWh[6]).toBe(450)
    expect(r.value.estimated.slice(6).every(Boolean)).toBe(true)
    expect(r.value.annualKWh).toBe(300 * 3 + 600 * 3 + 450 * 6) // 5400
  })

  it('finds peak, low month and summer share', () => {
    const units = [200, 200, 200, 300, 500, 800, 900, 700, 500, 300, 200, 200] // total 5000
    const r = analyzeConsumption(units)
    if (!r.ok) throw new Error('expected ok')
    expect(r.value.peakMonthIndex).toBe(6) // July
    expect(r.value.lowMonthIndex).toBe(0) // first lowest: January
    expect(r.value.summerShare).toBe(0.68) // (500+800+900+700+500) / 5000
  })

  it('refuses fewer than 6 known months', () => {
    const r = analyzeConsumption([1, 2, 3, 4, 5, null, null, null, null, null, null, null])
    expect(r).toEqual({ ok: false, error: { code: 'too_few_months', known: 5, required: 6 } })
  })

  it('refuses negative, NaN, absurd values and wrong length', () => {
    const good = Array(12).fill(100)
    expect(analyzeConsumption([...good.slice(0, 11), -1])).toEqual({ ok: false, error: { code: 'invalid_value', monthIndex: 11 } })
    expect(analyzeConsumption([NaN, ...good.slice(1)])).toEqual({ ok: false, error: { code: 'invalid_value', monthIndex: 0 } })
    expect(analyzeConsumption([50000, ...good.slice(1)]).ok).toBe(false)
    expect(analyzeConsumption(good.slice(0, 11))).toEqual({ ok: false, error: { code: 'wrong_length' } })
  })
})

describe('generation', () => {
  it('sums the yield (hand check: 1600)', () => {
    expect(annualYield(YIELD)).toBe(1600)
  })
  it('scales by size and shading', () => {
    expect(monthlyGeneration(2, YIELD, 10)[0]).toBe(180) // 2 × 100 × 0.9
  })
  it('rejects bad input', () => {
    expect(() => annualYield([1, 2, 3])).toThrow(RangeError)
    expect(() => monthlyGeneration(1, YIELD, 95)).toThrow(RangeError)
    expect(() => monthlyGeneration(-1, YIELD, 0)).toThrow(RangeError)
  })
})

describe('sizeSystem — hand-calculated reference cases', () => {
  it('Case 1: sized by consumption', () => {
    // ideal = 4800 / 1600 = 3.0 kWp; 3.0 / 0.55 = 5.45 → 6 panels = 3.3 kWp
    const r = sizeSystem(base)
    expect(r.idealKWp).toBe(3)
    expect(r.panelCount).toBe(6)
    expect(r.systemKWp).toBe(3.3)
    expect(r.limitedBy).toBe('consumption')
    expect(r.maxPanelsByLoad).toBe(9) // 5 / 0.55 = 9.09 → 9
    expect(r.annualGenerationKWh).toBe(5280) // 3.3 × 1600
    expect(r.coveragePct).toBe(110)
    expect(r.roofNeededSqFt).toBe(264) // 3.3 × 80
    expect(r.netBilling).toEqual({ eligible: true, issues: [] })
  })

  it('Case 2: capped by sanctioned load (NEPRA reg 3(2))', () => {
    // 2 kW / 0.55 = 3.64 → 3 panels = 1.65 kWp
    const r = sizeSystem({ ...base, sanctionedLoadKW: 2 })
    expect(r.panelCount).toBe(3)
    expect(r.systemKWp).toBe(1.65)
    expect(r.limitedBy).toBe('sanctioned_load')
  })

  it('Case 3: single-phase — no net billing, so no load cap, with a warning', () => {
    const r = sizeSystem({ ...base, sanctionedLoadKW: 2, connectionPhase: 'single' })
    expect(r.panelCount).toBe(6)
    expect(r.maxPanelsByLoad).toBeNull()
    expect(r.netBilling).toEqual({ eligible: false, issues: ['single_phase'] })
  })

  it('Case 4: capped by roof', () => {
    // 200 sq ft / 80 = 2.5 kWp; 2.5 / 0.55 = 4.55 → 4 panels = 2.2 kWp
    const r = sizeSystem({ ...base, roofAreaSqFt: 200 })
    expect(r.panelCount).toBe(4)
    expect(r.systemKWp).toBe(2.2)
    expect(r.limitedBy).toBe('roof')
  })

  it('Case 5: extra shading raises the size needed', () => {
    // effective yield 1600 × 0.8 = 1280; 4800 / 1280 = 3.75; / 0.55 = 6.82 → 7 panels = 3.85 kWp
    const r = sizeSystem({ ...base, extraShadingLossPct: 20 })
    expect(r.idealKWp).toBe(3.75)
    expect(r.panelCount).toBe(7)
    expect(r.monthlyGenerationKWh[0]).toBe(308) // 3.85 × 100 × 0.8
  })

  it('Case 6: exact fit does not add an extra panel (3.3 kWp = exactly 6 × 550 W)', () => {
    const r = sizeSystem({ ...base, annualKWh: 5280 })
    expect(r.panelCount).toBe(6)
  })

  it('Case 7: unknown phase / load are reported, not guessed', () => {
    expect(sizeSystem({ ...base, connectionPhase: null }).netBilling.issues).toEqual(['phase_unknown'])
    expect(sizeSystem({ ...base, sanctionedLoadKW: null }).netBilling.issues).toEqual(['sanctioned_load_unknown'])
  })

  it('Case 8: a tiny roof gives 0 panels and a below-minimum warning', () => {
    const r = sizeSystem({ ...base, roofAreaSqFt: 10 })
    expect(r.panelCount).toBe(0)
    expect(r.netBilling.issues).toContain('below_minimum')
  })

  it('invariant: monthly generation adds up to the annual figure', () => {
    for (const annualKWh of [1234, 3600, 9999]) {
      const r = sizeSystem({ ...base, annualKWh, sanctionedLoadKW: 20 })
      const sum = r.monthlyGenerationKWh.reduce((a, b) => a + b, 0)
      expect(Math.abs(sum - r.annualGenerationKWh)).toBeLessThan(0.05)
    }
  })

  it('rejects impossible inputs', () => {
    expect(() => sizeSystem({ ...base, annualKWh: 0 })).toThrow(RangeError)
    expect(() => sizeSystem({ ...base, panelWatt: -550 })).toThrow(RangeError)
    expect(() => sizeSystem({ ...base, targetCoveragePct: 0 })).toThrow(RangeError)
    expect(() => sizeSystem({ ...base, sanctionedLoadKW: 0 })).toThrow(RangeError)
  })
})
