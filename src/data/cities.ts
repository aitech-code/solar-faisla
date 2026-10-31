/*
  Supported cities: electricity company (DISCO) and solar data per city.
  The residential tariff is the same for every company (S.R.O. 279(I)/2026,
  Annex-A-1 for XWDISCOs and Annex-C for K-Electric), so only the solar output
  and the company name change with the city.

  Solar files: src/data/solar/<id>.json, made by `npm run fetch:pvgis`
  from scripts/cities.json (same ids and coordinates; a test checks this).
*/
import { readSolarResource, type SolarResource, type SolarResourceStatus } from './solarResource'

export type DiscoCode = 'KE' | 'LESCO' | 'FESCO' | 'IESCO' | 'MEPCO' | 'GEPCO' | 'PESCO' | 'QESCO' | 'HESCO' | 'SEPCO'

export const DISCOS: Record<DiscoCode, { en: string; ur: string }> = {
  KE: { en: 'K-Electric', ur: 'کے الیکٹرک' },
  LESCO: { en: 'LESCO (Lahore Electric Supply Company)', ur: 'لیسکو' },
  FESCO: { en: 'FESCO (Faisalabad Electric Supply Company)', ur: 'فیسکو' },
  IESCO: { en: 'IESCO (Islamabad Electric Supply Company)', ur: 'آئیسکو' },
  MEPCO: { en: 'MEPCO (Multan Electric Power Company)', ur: 'میپکو' },
  GEPCO: { en: 'GEPCO (Gujranwala Electric Power Company)', ur: 'گیپکو' },
  PESCO: { en: 'PESCO (Peshawar Electric Supply Company)', ur: 'پیسکو' },
  QESCO: { en: 'QESCO (Quetta Electric Supply Company)', ur: 'کیسکو' },
  HESCO: { en: 'HESCO (Hyderabad Electric Supply Company)', ur: 'حیسکو' },
  SEPCO: { en: 'SEPCO (Sukkur Electric Power Company)', ur: 'سیپکو' },
}

export interface City {
  id: string
  en: string
  ur: string
  disco: DiscoCode
  lat: number
  lng: number
}

export const CITIES: City[] = [
  { id: 'karachi', en: 'Karachi', ur: 'کراچی', disco: 'KE', lat: 24.8607, lng: 67.0011 },
  { id: 'lahore', en: 'Lahore', ur: 'لاہور', disco: 'LESCO', lat: 31.5204, lng: 74.3587 },
  { id: 'faisalabad', en: 'Faisalabad', ur: 'فیصل آباد', disco: 'FESCO', lat: 31.4504, lng: 73.135 },
  { id: 'rawalpindi', en: 'Rawalpindi', ur: 'راولپنڈی', disco: 'IESCO', lat: 33.5651, lng: 73.0169 },
  { id: 'islamabad', en: 'Islamabad', ur: 'اسلام آباد', disco: 'IESCO', lat: 33.6844, lng: 73.0479 },
  { id: 'multan', en: 'Multan', ur: 'ملتان', disco: 'MEPCO', lat: 30.1575, lng: 71.5249 },
  { id: 'gujranwala', en: 'Gujranwala', ur: 'گوجرانوالہ', disco: 'GEPCO', lat: 32.1877, lng: 74.1945 },
  { id: 'peshawar', en: 'Peshawar', ur: 'پشاور', disco: 'PESCO', lat: 34.01444, lng: 71.5675 },
  { id: 'quetta', en: 'Quetta', ur: 'کوئٹہ', disco: 'QESCO', lat: 30.1798, lng: 66.975 },
  { id: 'hyderabad', en: 'Hyderabad', ur: 'حیدرآباد', disco: 'HESCO', lat: 25.396, lng: 68.3578 },
  { id: 'sialkot', en: 'Sialkot', ur: 'سیالکوٹ', disco: 'GEPCO', lat: 32.4945, lng: 74.5229 },
  { id: 'bahawalpur', en: 'Bahawalpur', ur: 'بہاولپور', disco: 'MEPCO', lat: 29.3956, lng: 71.6836 },
  { id: 'sargodha', en: 'Sargodha', ur: 'سرگودھا', disco: 'FESCO', lat: 32.074, lng: 72.6861 },
  { id: 'sukkur', en: 'Sukkur', ur: 'سکھر', disco: 'SEPCO', lat: 27.7052, lng: 68.8574 },
  { id: 'larkana', en: 'Larkana', ur: 'لاڑکانہ', disco: 'SEPCO', lat: 27.557, lng: 68.2264 },
  { id: 'rahim-yar-khan', en: 'Rahim Yar Khan', ur: 'رحیم یار خان', disco: 'MEPCO', lat: 28.4202, lng: 70.2952 },
  { id: 'gujrat', en: 'Gujrat', ur: 'گجرات', disco: 'GEPCO', lat: 32.5731, lng: 74.0789 },
  { id: 'abbottabad', en: 'Abbottabad', ur: 'ایبٹ آباد', disco: 'PESCO', lat: 34.1688, lng: 73.2215 },
  { id: 'mardan', en: 'Mardan', ur: 'مردان', disco: 'PESCO', lat: 34.1986, lng: 72.0404 },
  { id: 'dera-ismail-khan', en: 'Dera Ismail Khan', ur: 'ڈیرہ اسماعیل خان', disco: 'PESCO', lat: 31.8314, lng: 70.9019 },
]

export const DEFAULT_CITY_ID = 'peshawar'

const solarFiles = import.meta.glob('./solar/*.json', { eager: true, import: 'default' }) as Record<string, unknown>

export function solarStatusFor(cityId: string): SolarResourceStatus {
  const raw = solarFiles[`./solar/${cityId}.json`]
  if (raw === undefined) return { status: 'not_fetched' }
  const status = readSolarResource(raw)
  // A file must belong to the city it is named after.
  if (status.status === 'ok' && status.data.cityId !== cityId) return { status: 'invalid' }
  return status
}

export function solarFor(cityId: string): SolarResource | null {
  const s = solarStatusFor(cityId)
  return s.status === 'ok' ? s.data : null
}

export function findCity(cityId: string): City {
  return CITIES.find((c) => c.id === cityId) ?? CITIES.find((c) => c.id === DEFAULT_CITY_ID)!
}

export function isCityId(v: unknown): v is string {
  return typeof v === 'string' && CITIES.some((c) => c.id === v)
}

/** Nearest supported city (great-circle distance), for a site location. */
export function nearestCity(lat: number, lng: number): { city: City; km: number } {
  let best = CITIES[0]
  let bestKm = Infinity
  for (const c of CITIES) {
    const km = haversineKm(lat, lng, c.lat, c.lng)
    if (km < bestKm) {
      best = c
      bestKm = km
    }
  }
  return { city: best, km: bestKm }
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(toRad(lat2 - lat1) / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lng2 - lng1) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))
}
