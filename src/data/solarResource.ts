/*
  Solar data per city, produced by `npm run fetch:pvgis` (scripts/fetch-pvgis.mjs).
  The app checks the file before using it; a missing or damaged file shows a
  clear message instead of made-up numbers.
*/
import peshawarRaw from './solar/peshawar.json'

export interface SolarResource {
  cityId: string
  cityName: string
  latitude: number
  longitude: number
  monthlyKWhPerKWp: number[]
  annualKWhPerKWp: number
  tiltDeg: number | null
  azimuthDeg: number | null
  systemLossPct: number
  radiationDatabase: string | null
  dataSource: string
  sourceUrl: string
  fetchedAt: string
}

export type SolarResourceStatus = { status: 'ok'; data: SolarResource } | { status: 'not_fetched' } | { status: 'invalid' }

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export function readSolarResource(raw: unknown): SolarResourceStatus {
  if (!raw || typeof raw !== 'object') return { status: 'invalid' }
  const r = raw as Record<string, unknown>
  if (r.status === 'not_fetched') return { status: 'not_fetched' }
  const months = r.monthlyKWhPerKWp
  if (
    r.status !== 'ok' ||
    typeof r.cityId !== 'string' ||
    typeof r.cityName !== 'string' ||
    !Array.isArray(months) ||
    months.length !== 12 ||
    !months.every((v) => isNum(v) && v > 20 && v < 300) ||
    !isNum(r.annualKWhPerKWp) ||
    !isNum(r.latitude) ||
    !isNum(r.longitude) ||
    !isNum(r.systemLossPct) ||
    typeof r.dataSource !== 'string' ||
    typeof r.sourceUrl !== 'string' ||
    typeof r.fetchedAt !== 'string'
  ) {
    return { status: 'invalid' }
  }
  return {
    status: 'ok',
    data: {
      cityId: r.cityId,
      cityName: r.cityName,
      latitude: r.latitude,
      longitude: r.longitude,
      monthlyKWhPerKWp: months as number[],
      annualKWhPerKWp: r.annualKWhPerKWp,
      tiltDeg: isNum(r.tiltDeg) ? r.tiltDeg : null,
      azimuthDeg: isNum(r.azimuthDeg) ? r.azimuthDeg : null,
      systemLossPct: r.systemLossPct,
      radiationDatabase: typeof r.radiationDatabase === 'string' ? r.radiationDatabase : null,
      dataSource: r.dataSource,
      sourceUrl: r.sourceUrl,
      fetchedAt: r.fetchedAt,
    },
  }
}

export const PESHAWAR_SOLAR = readSolarResource(peshawarRaw)
