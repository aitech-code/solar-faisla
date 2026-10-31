import { describe, expect, it } from 'vitest'
import scriptCities from '../../scripts/cities.json'
import { CITIES, DISCOS, findCity, nearestCity, solarFor, solarStatusFor } from './cities'

describe('cities', () => {
  it('match scripts/cities.json (ids, company, coordinates)', () => {
    expect(scriptCities.map((c) => c.id)).toEqual(CITIES.map((c) => c.id))
    for (const c of CITIES) {
      const s = scriptCities.find((x) => x.id === c.id)!
      expect([s.latitude, s.longitude, s.disco]).toEqual([c.lat, c.lng, c.disco])
      expect(DISCOS[c.disco]).toBeDefined()
    }
  })

  it('has valid PVGIS solar data for every city', () => {
    for (const c of CITIES) {
      const status = solarStatusFor(c.id)
      expect(status.status, c.id).toBe('ok')
      const s = solarFor(c.id)!
      expect(s.latitude).toBe(c.lat)
      expect(s.annualKWhPerKWp).toBeGreaterThan(1400)
      expect(s.annualKWhPerKWp).toBeLessThan(2000)
      const sum = Math.round(s.monthlyKWhPerKWp.reduce((a, b) => a + b, 0) * 10) / 10
      expect(sum).toBeCloseTo(s.annualKWhPerKWp, 1)
    }
  })

  it('keeps the original Peshawar download unchanged', () => {
    const p = solarFor('peshawar')!
    expect(p.annualKWhPerKWp).toBe(1580.2)
    expect(p.fetchedAt).toBe('2026-10-30T11:07:18.373Z')
  })

  it('finds the nearest city and falls back to Peshawar for unknown ids', () => {
    expect(nearestCity(33.7, 73.05).city.id).toBe('islamabad')
    expect(nearestCity(24.9, 67.1).city.id).toBe('karachi')
    expect(findCity('nowhere').id).toBe('peshawar')
    expect(solarStatusFor('nowhere').status).toBe('not_fetched')
  })
})
