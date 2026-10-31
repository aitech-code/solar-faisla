/*
  Site details (customer name, customer ID, exact location).
  Kept only on this device, like everything else in the app.
*/

export const SITE_STORAGE_KEY = 'solar-faisla:site:v1'

/** Peshawar reference point used for the solar data (scripts/cities.json). */
export const SOLAR_DATA_POINT = { lat: 34.01444, lng: 71.5675 }
/** Beyond this distance the Peshawar solar data may not represent the site well. */
export const SOLAR_DATA_RADIUS_KM = 50

export interface SiteLocation {
  lat: number
  lng: number
  /** GPS accuracy in metres (null when typed in or pasted). */
  accuracyM: number | null
  source: 'gps' | 'manual'
  /** ISO time the location was recorded. */
  recordedAt: string
}

export interface SiteDetails {
  customerName: string
  customerId: string
  location: SiteLocation | null
}

export const EMPTY_SITE: SiteDetails = { customerName: '', customerId: '', location: null }

const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O, 1/I

/** Readable customer ID, e.g. SF-261031-7K4Q (date + 4 random characters). */
export function newCustomerId(date = new Date(), random: () => number = Math.random): string {
  const yy = String(date.getFullYear() % 100).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  let tail = ''
  for (let i = 0; i < 4; i++) tail += ID_ALPHABET[Math.floor(random() * ID_ALPHABET.length) % ID_ALPHABET.length]
  return `SF-${yy}${mm}${dd}-${tail}`
}

export function isValidLatLng(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)
}

/**
 * Reads coordinates typed as "34.0144, 71.5675" or pasted from a Google Maps link
 * (…/@34.0144,71.5675,17z, ?q=34.0144,71.5675, !3d34.0144!4d71.5675).
 * Short links (maps.app.goo.gl) do not contain coordinates and return null.
 */
export function parseCoordinates(text: string): { lat: number; lng: number } | null {
  const s = text.trim()
  if (!s) return null
  const num = '(-?\\d{1,3}(?:\\.\\d+)?)'
  const patterns = [
    new RegExp(`!3d${num}!4d${num}`), // exact place pin
    new RegExp(`[?&](?:q|query|ll|destination)=${num}(?:,|%2C)\\s*${num}`, 'i'),
    new RegExp(`@${num},${num}`),
    new RegExp(`^${num}\\s*[,\\s]\\s*${num}$`),
  ]
  for (const p of patterns) {
    const m = s.match(p)
    if (m) {
      const lat = Number(m[1])
      const lng = Number(m[2])
      if (isValidLatLng(lat, lng)) return { lat, lng }
    }
  }
  return null
}

export function formatLatLng(lat: number, lng: number): string {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`
}

export function googleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`
}

/** Great-circle distance in km (haversine). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function restoreSite(raw: unknown): SiteDetails {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_SITE }
  const r = raw as Record<string, unknown>
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
  let location: SiteLocation | null = null
  const l = r.location as Record<string, unknown> | null | undefined
  if (l && typeof l === 'object' && typeof l.lat === 'number' && typeof l.lng === 'number' && isValidLatLng(l.lat, l.lng)) {
    location = {
      lat: l.lat,
      lng: l.lng,
      accuracyM: typeof l.accuracyM === 'number' && l.accuracyM >= 0 ? l.accuracyM : null,
      source: l.source === 'gps' ? 'gps' : 'manual',
      recordedAt: str(l.recordedAt, 40),
    }
  }
  return { customerName: str(r.customerName, 120), customerId: str(r.customerId, 40), location }
}

export function loadSite(): SiteDetails {
  try {
    return restoreSite(JSON.parse(localStorage.getItem(SITE_STORAGE_KEY) ?? 'null'))
  } catch {
    return { ...EMPTY_SITE }
  }
}

export function saveSite(site: SiteDetails): void {
  try {
    localStorage.setItem(SITE_STORAGE_KEY, JSON.stringify(site))
  } catch {
    /* storage full or blocked: keep working in memory */
  }
}

export function hasSiteDetails(site: SiteDetails): boolean {
  return site.customerName.trim() !== '' || site.customerId.trim() !== '' || site.location !== null
}

/** Local date-time with UTC offset, e.g. "31 Oct 2026, 14:05 (UTC+05:00)". English digits for the photo stamp. */
export function formatStampTime(d: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const p = (n: number) => String(n).padStart(2, '0')
  const off = -d.getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  const abs = Math.abs(off)
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())} (UTC${sign}${p(Math.floor(abs / 60))}:${p(abs % 60)})`
}

/** Keeps an English date or number in reading order inside Urdu (right-to-left) sentences. */
export const isolateLtr = (text: string): string => `\u2066${text}\u2069`
