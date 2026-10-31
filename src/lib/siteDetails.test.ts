import { describe, expect, it } from 'vitest'
import {
  distanceKm,
  formatStampTime,
  googleMapsUrl,
  hasSiteDetails,
  newCustomerId,
  parseCoordinates,
  restoreSite,
} from './siteDetails'

describe('customer ID', () => {
  it('uses the date and 4 unambiguous characters', () => {
    const id = newCustomerId(new Date(2026, 9, 31), () => 0)
    expect(id).toBe('SF-261031-AAAA')
    expect(newCustomerId(new Date(2026, 0, 5))).toMatch(/^SF-260105-[A-HJ-NP-Z2-9]{4}$/)
  })
})

describe('parseCoordinates', () => {
  it('reads typed coordinates', () => {
    expect(parseCoordinates('34.01444, 71.5675')).toEqual({ lat: 34.01444, lng: 71.5675 })
    expect(parseCoordinates(' 34.01444 71.5675 ')).toEqual({ lat: 34.01444, lng: 71.5675 })
  })
  it('reads Google Maps links, preferring the exact pin', () => {
    expect(parseCoordinates('https://www.google.com/maps/@34.0151,71.5249,17z')).toEqual({ lat: 34.0151, lng: 71.5249 })
    expect(parseCoordinates('https://www.google.com/maps?q=34.0151,71.5249')).toEqual({ lat: 34.0151, lng: 71.5249 })
    expect(parseCoordinates('https://www.google.com/maps/place/X/@34.1,71.1,15z/data=!3d34.0151!4d71.5249')).toEqual({ lat: 34.0151, lng: 71.5249 })
  })
  it('rejects text without coordinates, short links and impossible values', () => {
    expect(parseCoordinates('')).toBeNull()
    expect(parseCoordinates('Hayatabad Phase 3')).toBeNull()
    expect(parseCoordinates('https://maps.app.goo.gl/abc123')).toBeNull()
    expect(parseCoordinates('95, 71')).toBeNull()
    expect(parseCoordinates('0, 0')).toBeNull()
  })
})

const PESHAWAR = { lat: 34.01444, lng: 71.5675 }

describe('distance and links', () => {
  it('measures Peshawar to Islamabad as roughly 150 km', () => {
    const d = distanceKm(PESHAWAR, { lat: 33.6844, lng: 73.0479 })
    expect(d).toBeGreaterThan(140)
    expect(d).toBeLessThan(160)
    expect(distanceKm(PESHAWAR, PESHAWAR)).toBe(0)
  })
  it('builds a Google Maps search link', () => {
    expect(googleMapsUrl(34.01444, 71.5675)).toBe('https://www.google.com/maps/search/?api=1&query=34.014440,71.567500')
  })
})

describe('restoreSite', () => {
  it('keeps valid data and drops broken parts', () => {
    const site = restoreSite({ customerName: 'Test', customerId: 'SF-1', location: { lat: 34, lng: 71.5, accuracyM: 8, source: 'gps', recordedAt: 'x' } })
    expect(site.location?.source).toBe('gps')
    expect(hasSiteDetails(site)).toBe(true)
    expect(restoreSite({ location: { lat: 'a', lng: 2 } }).location).toBeNull()
    expect(restoreSite(null)).toEqual({ customerName: '', customerId: '', location: null })
    expect(hasSiteDetails(restoreSite(null))).toBe(false)
  })
})

describe('formatStampTime', () => {
  it('shows date, 24-hour time and UTC offset', () => {
    expect(formatStampTime(new Date(2026, 9, 31, 14, 5))).toMatch(/^31 Oct 2026, 14:05 \(UTC[+-]\d{2}:\d{2}\)$/)
  })
})
