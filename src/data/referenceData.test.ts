import { describe, expect, it } from 'vitest'
import seedSql from '../../supabase/data/reference_2026.sql?raw'
import { BUILT_IN_REFERENCE, fetchExportRate, fetchPublishedTariff, loadReferenceData } from '../lib/referenceData'
import { PESCO_RESIDENTIAL_FEB_2026 } from './tariffs'
import { parseTariffComponents, tariffComponents, tariffFromRow, type TariffRow } from './tariffSchema'

const good = tariffComponents(PESCO_RESIDENTIAL_FEB_2026)
const clone = () => JSON.parse(JSON.stringify(good))

describe('parseTariffComponents', () => {
  it('accepts the verified S.R.O. 279 tariff', () => {
    expect(parseTariffComponents(clone())).toEqual(good)
  })
  it('the seed SQL contains exactly the same rates as the built-in tariff', () => {
    const sql = seedSql
    const json = sql.slice(sql.indexOf("'{") + 1, sql.indexOf("}'::jsonb") + 1)
    expect(parseTariffComponents(JSON.parse(json))).toEqual(good)
  })
  it('rejects broken or dangerous tariffs', () => {
    const cases: [string, (c: ReturnType<typeof clone>) => void][] = [
      ['negative rate', (c) => (c.unprotected[0].rate = -1)],
      ['absurd rate', (c) => (c.unprotected[0].rate = 999)],
      ['slabs out of order', (c) => (c.unprotected[2].upTo = 150)],
      ['last unprotected slab not open-ended', (c) => (c.unprotected[7].upTo = 800)],
      ['open slab in the middle', (c) => (c.unprotected[3].upTo = null)],
      ['protected with 3 slabs', (c) => c.protected.push({ upTo: 300, rate: 20, fixedPerKW: 300 })],
      ['missing time-of-use', (c) => delete c.tou],
      ['text instead of number', (c) => (c.tou.peak = '46.85')],
      ['fixed-load share above 100%', (c) => (c.tou.fixedLoadShare = 2)],
    ]
    for (const [name, breakIt] of cases) {
      const c = clone()
      breakIt(c)
      expect(parseTariffComponents(c), name).toBeNull()
    }
    expect(parseTariffComponents(null)).toBeNull()
    expect(parseTariffComponents([])).toBeNull()
  })
})

const row: TariffRow = {
  id: 'r1',
  disco_code: 'PESCO',
  version_label: 'TEST version (fictional)',
  components: { ...clone(), unprotected: [...clone().unprotected.slice(0, 7), { upTo: null, rate: 50, fixedPerKW: 700 }] },
  effective_from: '2026-12-15',
  source_title: 'TEST source',
  source_url: null,
  source_document_date: '2026-12-10',
  verification_status: 'verified',
  verified_at: '2026-12-11T10:00:00Z',
  notes: 'TEST',
  status: 'published',
}
const config = { status: 'ok' as const, url: 'https://abc.supabase.co', key: 'sb_publishable_x' }
const respond = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))

describe('loading reference data from Supabase', () => {
  it('maps a database row to a tariff', () => {
    const t = tariffFromRow(row)
    expect(t?.unprotected[7]).toEqual({ upTo: null, rate: 50, fixedPerKW: 700 })
    expect(t?.verification.status).toBe('verified')
  })
  it('asks only for PUBLISHED PESCO residential tariffs effective by today, newest first', async () => {
    let asked = ''
    await fetchPublishedTariff(config, '2026-11-01', (url) => {
      asked = url
      return respond([row])
    })
    const u = new URL(asked)
    expect(u.pathname).toBe('/rest/v1/tariff_rules')
    expect(u.searchParams.get('status')).toBe('eq.published')
    expect(u.searchParams.get('disco_code')).toBe('eq.PESCO')
    expect(u.searchParams.get('effective_from')).toBe('lte.2026-11-01')
    expect(u.searchParams.get('order')).toBe('effective_from.desc,created_at.desc')
  })
  it('falls back to the built-in tariff on errors, empty results or bad data', async () => {
    for (const f of [
      () => Promise.reject(new Error('offline')),
      () => respond({ message: 'error' }, 500),
      () => respond([]),
      () => respond([{ ...row, components: { broken: true } }]),
    ]) {
      const r = await loadReferenceData(config, '2026-11-01', f)
      expect(r.tariff).toBe(PESCO_RESIDENTIAL_FEB_2026)
      expect(r.tariffOrigin).toBe('built_in')
    }
  })
  it('without a database configured, uses built-in data and makes no request', async () => {
    let called = false
    const r = await loadReferenceData({ status: 'not_configured' }, '2026-11-01', () => {
      called = true
      return respond([])
    })
    expect(r).toBe(BUILT_IN_REFERENCE)
    expect(called).toBe(false)
  })
  it('export rate: uses a published figure; keeps the built-in one when no figure is published', async () => {
    const withRate = await fetchExportRate(config, '2026-11-01', () =>
      respond([{ export_rate_pkr_per_kwh: '11.20', verification_status: 'verified', source_title: 'TEST', source_document_date: '2026-11-01' }]),
    )
    expect(withRate).toEqual({ rate: 11.2, verified: true, source: 'TEST, 2026-11-01', origin: 'database' })
    const empty = await fetchExportRate(config, '2026-11-01', () => respond([{ export_rate_pkr_per_kwh: null, verification_status: 'verified' }]))
    expect(empty).toBeNull()
  })
  it('sends the publishable key only in the apikey header', async () => {
    let headers: Record<string, string> = {}
    await fetchPublishedTariff(config, '2026-11-01', (_u, init) => {
      headers = init?.headers as Record<string, string>
      return respond([row])
    })
    expect(headers.apikey).toBe('sb_publishable_x')
    expect(headers.Authorization).toBeUndefined()
  })
})
