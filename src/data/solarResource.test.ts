import { describe, expect, it } from 'vitest'
import { readSolarResource } from './solarResource'

// FICTIONAL record for testing the checks only.
const good = {
  status: 'ok',
  cityId: 'x',
  cityName: 'X',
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
  fetchedAt: '2026-10-30T00:00:00Z',
}

describe('readSolarResource', () => {
  it('accepts a complete record', () => {
    expect(readSolarResource(good).status).toBe('ok')
  })
  it('reports data not fetched yet', () => {
    expect(readSolarResource({ status: 'not_fetched' })).toEqual({ status: 'not_fetched' })
  })
  it('rejects damaged data', () => {
    expect(readSolarResource(null).status).toBe('invalid')
    expect(readSolarResource({ ...good, monthlyKWhPerKWp: good.monthlyKWhPerKWp.slice(1) }).status).toBe('invalid')
    expect(readSolarResource({ ...good, monthlyKWhPerKWp: [...good.monthlyKWhPerKWp.slice(1), -5] }).status).toBe('invalid')
    expect(readSolarResource({ ...good, fetchedAt: undefined }).status).toBe('invalid')
  })
})
