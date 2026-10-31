/*
  Loads the PUBLISHED tariff and net-billing rule from Supabase (read-only,
  public). Uses plain fetch — no Supabase library — to keep the public app small.
  Anything missing, slow or malformed returns null, and the app keeps using
  its built-in verified data.
*/
import { EXPORT_RATE_INFO, PESCO_RESIDENTIAL_FEB_2026, type ResidentialTariff } from '../data/tariffs'
import { tariffFromRow, type TariffRow } from '../data/tariffSchema'
import type { SupabaseConfig } from './supabaseConfig'

type OkConfig = Extract<SupabaseConfig, { status: 'ok' }>
type FetchLike = (url: string, init?: RequestInit) => Promise<Response>

export interface ExportRateInfo {
  rate: number
  verified: boolean
  source: string
  origin: 'database' | 'built_in'
}

export const BUILT_IN_EXPORT_RATE: ExportRateInfo = {
  rate: EXPORT_RATE_INFO.defaultRate,
  verified: false,
  source: EXPORT_RATE_INFO.source,
  origin: 'built_in',
}

export function publicHeaders(key: string): Record<string, string> {
  // New publishable keys go only in `apikey`; legacy JWT anon keys also as Bearer (Supabase's rules).
  return key.startsWith('sb_publishable_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` }
}

async function getRows(config: OkConfig, path: string, fetchImpl: FetchLike): Promise<unknown[] | null> {
  try {
    const res = await fetchImpl(`${config.url}/rest/v1/${path}`, {
      headers: { ...publicHeaders(config.key), Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return null
    const data: unknown = await res.json()
    return Array.isArray(data) ? data : null
  } catch {
    return null
  }
}

export async function fetchPublishedTariff(
  config: OkConfig,
  today: string,
  fetchImpl: FetchLike = fetch,
): Promise<ResidentialTariff | null> {
  const q = new URLSearchParams({
    select: '*',
    disco_code: 'eq.PESCO',
    category: 'eq.residential',
    status: 'eq.published',
    effective_from: `lte.${today}`,
    order: 'effective_from.desc,created_at.desc',
    limit: '1',
  })
  const rows = await getRows(config, `tariff_rules?${q.toString()}`, fetchImpl)
  if (!rows || rows.length === 0) return null
  return tariffFromRow(rows[0] as TariffRow)
}

export async function fetchExportRate(config: OkConfig, today: string, fetchImpl: FetchLike = fetch): Promise<ExportRateInfo | null> {
  const q = new URLSearchParams({
    select: 'export_rate_pkr_per_kwh,verification_status,source_title,source_document_date',
    regime: 'eq.net_billing',
    status: 'eq.published',
    effective_from: `lte.${today}`,
    order: 'effective_from.desc,created_at.desc',
    limit: '1',
  })
  const rows = await getRows(config, `regulatory_rules?${q.toString()}`, fetchImpl)
  const row = rows?.[0] as Record<string, unknown> | undefined
  if (!row) return null
  // PostgREST returns numeric columns as numbers or strings depending on settings.
  const raw = row.export_rate_pkr_per_kwh
  const rate = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) return null // no figure published → keep the built-in one
  return {
    rate,
    verified: row.verification_status === 'verified',
    source: [row.source_title, row.source_document_date].filter((x) => typeof x === 'string' && x).join(', ') || 'Database',
    origin: 'database',
  }
}

export interface ReferenceData {
  tariff: ResidentialTariff
  tariffOrigin: 'database' | 'built_in'
  exportRate: ExportRateInfo
}

export const BUILT_IN_REFERENCE: ReferenceData = {
  tariff: PESCO_RESIDENTIAL_FEB_2026,
  tariffOrigin: 'built_in',
  exportRate: BUILT_IN_EXPORT_RATE,
}

export async function loadReferenceData(config: SupabaseConfig, today: string, fetchImpl: FetchLike = fetch): Promise<ReferenceData> {
  if (config.status !== 'ok') return BUILT_IN_REFERENCE
  const [tariff, exportRate] = await Promise.all([fetchPublishedTariff(config, today, fetchImpl), fetchExportRate(config, today, fetchImpl)])
  return {
    tariff: tariff ?? PESCO_RESIDENTIAL_FEB_2026,
    tariffOrigin: tariff ? 'database' : 'built_in',
    exportRate: exportRate ?? BUILT_IN_EXPORT_RATE,
  }
}

export function todayIso(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
