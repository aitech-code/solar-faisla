import { describe, expect, it } from 'vitest'
import { stampLines } from './sitePhotos'

const base = { takenAt: new Date(2026, 9, 31, 14, 5), customerId: 'SF-261031-7K4Q' }

describe('stampLines', () => {
  it('labels camera time, photo GPS and customer ID', () => {
    const lines = stampLines({ ...base, timeSource: 'camera', offset: '+05:00', lat: 34.01444, lng: 71.5675, locationSource: 'photo' })
    expect(lines).toEqual(['Taken: 31 Oct 2026, 14:05 (UTC+05:00)', 'Photo GPS: 34.014440, 71.567500', 'SF-261031-7K4Q · Solar Faisla'])
  })
  it('says honestly when the time is only the file time and the location is the site pin', () => {
    const lines = stampLines({ ...base, timeSource: 'file', lat: 34, lng: 71.5, locationSource: 'site', accuracyM: 7.6 })
    expect(lines[0]).toMatch(/^File time: 31 Oct 2026, 14:05/)
    expect(lines[1]).toBe('Site: 34.000000, 71.500000 ±8 m')
  })
  it('omits location when there is none', () => {
    const lines = stampLines({ ...base, customerId: '', timeSource: 'camera', lat: null, lng: null, locationSource: null })
    expect(lines).toHaveLength(2)
    expect(lines[1]).toBe('Solar Faisla')
  })
})
