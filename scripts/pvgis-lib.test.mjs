import { describe, expect, it } from 'vitest'
import { buildPvcalcUrl, parsePvcalc, toSql, DEFAULT_SETTINGS } from './pvgis-lib.mjs'

const city = { id: 'testcity', name: "Test City", latitude: 34.01444, longitude: 71.5675, coordinateSource: 'test' }
// FICTIONAL fixture in the shape PVGIS returns; numbers are invented for testing.
const fixture = (rows) => ({
  inputs: { meteo_data: { radiation_db: 'TEST-DB' }, mounting_system: { fixed: { slope: { value: 30 }, azimuth: { value: 0 } } } },
  outputs: { monthly: { fixed: rows } },
})
const months = (vals) => vals.map((E_m, i) => ({ month: i + 1, E_m }))
const GOOD = [100, 110, 140, 150, 165, 160, 150, 145, 140, 130, 110, 100]

describe('PVGIS helpers', () => {
  it('builds the request URL with our settings', () => {
    const url = buildPvcalcUrl(city)
    expect(url.startsWith('https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?')).toBe(true)
    expect(url).toContain('lat=34.01444')
    expect(url).toContain('lon=71.5675')
    expect(url).toContain('peakpower=1')
    expect(url).toContain('loss=14')
    expect(url).toContain('optimalangles=1')
    expect(url).toContain('outputformat=json')
  })

  it('parses monthly values in calendar order, even if rows are shuffled', () => {
    const rows = months(GOOD).reverse()
    const r = parsePvcalc(fixture(rows), city, DEFAULT_SETTINGS, 'u', 't')
    expect(r.monthlyKWhPerKWp).toEqual(GOOD)
    expect(r.annualKWhPerKWp).toBe(1600)
    expect(r.tiltDeg).toBe(30)
    expect(r.radiationDatabase).toBe('TEST-DB')
  })

  it('refuses an unexpected format instead of saving wrong numbers', () => {
    expect(() => parsePvcalc({ message: 'error' }, city, DEFAULT_SETTINGS, 'u', 't')).toThrow(/outputs.monthly.fixed/)
    expect(() => parsePvcalc(fixture(months(GOOD.slice(0, 11))), city, DEFAULT_SETTINGS, 'u', 't')).toThrow(/Month 12/)
    expect(() => parsePvcalc(fixture([...months(GOOD), { month: 1, E_m: 100 }]), city, DEFAULT_SETTINGS, 'u', 't')).toThrow(/twice/)
    expect(() => parsePvcalc(fixture(months(GOOD.map((v) => v * 3))), city, DEFAULT_SETTINGS, 'u', 't')).toThrow(/outside/)
  })

  it('creates SQL with quotes escaped and DRAFT status', () => {
    const r = parsePvcalc(fixture(months(GOOD)), { ...city, name: "O'Town" }, DEFAULT_SETTINGS, 'u', 't')
    const sql = toSql(r)
    expect(sql).toContain("'o''town'")
    expect(sql).toContain("'draft'")
    expect(sql).toContain('array[100, 110, 140')
  })
})
