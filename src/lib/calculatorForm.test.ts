import { describe, expect, it } from 'vitest'
import { NEPRA_PROSUMER_2026 } from '../data/regulations'
import type { SolarResource } from '../data/solarResource'
import { DEFAULT_FORM, evaluateForm, parseField, restoreForm, type CalculatorForm } from './calculatorForm'

// FICTIONAL solar data for tests (year total 1600 kWh/kWp).
const solar: SolarResource = {
  cityId: 'test',
  cityName: 'Test',
  latitude: 34,
  longitude: 71.5,
  monthlyKWhPerKWp: [100, 110, 140, 150, 165, 160, 150, 145, 140, 130, 110, 100],
  annualKWhPerKWp: 1600,
  tiltDeg: 30,
  azimuthDeg: 0,
  systemLossPct: 14,
  radiationDatabase: 'TEST',
  dataSource: 'test',
  sourceUrl: 'https://example.invalid',
  fetchedAt: '2026-10-30',
}

const filled: CalculatorForm = { ...DEFAULT_FORM, months: Array(12).fill('400'), phase: 'three', sanctionedLoadKW: '5' }

describe('parseField', () => {
  it('reads plain and comma numbers', () => {
    expect(parseField(' 1,234 ')).toEqual({ kind: 'number', value: 1234 })
    expect(parseField('12.5')).toEqual({ kind: 'number', value: 12.5 })
    expect(parseField('')).toEqual({ kind: 'empty' })
  })
  it('rejects negatives, letters and exponent tricks', () => {
    for (const bad of ['-5', 'abc', '1e5', '12..3', '٤٥٠']) expect(parseField(bad).kind).toBe('invalid')
  })
})

describe('evaluateForm', () => {
  it('produces the same result as the hand-checked engine case (4800 kWh → 6 × 550 W)', () => {
    const e = evaluateForm(filled, solar, NEPRA_PROSUMER_2026)
    expect(e.sizing?.panelCount).toBe(6)
    expect(e.sizing?.systemKWp).toBe(3.3)
  })
  it('gives no size until 6 months are entered', () => {
    const e = evaluateForm({ ...filled, months: ['400', '400', '', '', '', '', '', '', '', '', '', ''] }, solar, NEPRA_PROSUMER_2026)
    expect(e.sizing).toBeNull()
    expect(e.consumption.ok).toBe(false)
  })
  it('flags a mistyped month instead of ignoring it', () => {
    const months = [...filled.months]
    months[3] = '4OO'
    const e = evaluateForm({ ...filled, months }, solar, NEPRA_PROSUMER_2026)
    expect(e.monthErrors[3]).toBe(true)
    expect(e.sizing).toBeNull()
  })
  it('flags out-of-range settings', () => {
    const e = evaluateForm({ ...filled, panelWatt: '50', shadingPct: '95', sanctionedLoadKW: '0' }, solar, NEPRA_PROSUMER_2026)
    expect(e.fieldErrors).toEqual({ panelWatt: true, shadingPct: true, sanctionedLoadKW: true })
    expect(e.sizing).toBeNull()
  })
  it('without solar data, still analyses consumption but gives no size', () => {
    const e = evaluateForm(filled, null, NEPRA_PROSUMER_2026)
    expect(e.consumption.ok).toBe(true)
    expect(e.sizing).toBeNull()
  })
  it('all-zero bills give no size (nothing to cover)', () => {
    const e = evaluateForm({ ...filled, months: Array(12).fill('0') }, solar, NEPRA_PROSUMER_2026)
    expect(e.sizing).toBeNull()
  })
})

describe('restoreForm', () => {
  it('returns defaults for missing or broken data', () => {
    expect(restoreForm(null)).toEqual(DEFAULT_FORM)
    expect(restoreForm('{not json')).toEqual(DEFAULT_FORM)
    expect(restoreForm('[1,2]')).toEqual({ ...DEFAULT_FORM })
  })
  it('restores a saved form and cleans odd values', () => {
    const saved = JSON.stringify({ ...filled, phase: 'hack', panelWatt: 99 })
    const r = restoreForm(saved)
    expect(r.months[0]).toBe('400')
    expect(r.phase).toBe('unknown')
    expect(r.panelWatt).toBe(DEFAULT_FORM.panelWatt)
  })
})
