/*
  End-to-end check of the admin publishing flow against a REAL PostgREST server
  and PostgreSQL with the Phase 3 schema + security (the same software Supabase
  runs). Skipped unless VITE_TEST_REST_URL and VITE_TEST_JWT_SECRET are set.
*/
import { PostgrestClient } from '@supabase/postgrest-js'
import { describe, expect, it } from 'vitest'
import { PESCO_RESIDENTIAL_FEB_2026 as T } from '../data/tariffs'
import { tariffComponents } from '../data/tariffSchema'
import { fetchExportRate, fetchPublishedTariff } from '../lib/referenceData'
import { componentsFromDraft, draftFromTariff, rowFromDraft } from './tariffDraft'

const URL_ = import.meta.env.VITE_TEST_REST_URL as string | undefined
const SECRET = import.meta.env.VITE_TEST_JWT_SECRET as string | undefined
const ADMIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const USER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const b64 = (s: string) => b64url(new TextEncoder().encode(s))
async function jwt(sub: string): Promise<string> {
  const body = `${b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64(JSON.stringify({ role: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 600 }))}`
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SECRET!), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)))
  return `${body}.${b64url(sig)}`
}
const asUser = async (sub: string) => new PostgrestClient(`${URL_}/rest/v1`, { headers: { Authorization: `Bearer ${await jwt(sub)}` } })
const config = () => ({ status: 'ok' as const, url: URL_!, key: 'sb_publishable_test' })

describe.skipIf(!URL_ || !SECRET)('admin publishing flow (real PostgREST)', () => {
  const label = `TEST ${Date.now()} (fictional)`

  it('public app reads the seeded S.R.O. 279 tariff exactly', async () => {
    const t = await fetchPublishedTariff(config(), '2026-11-01')
    expect(t && tariffComponents(t)).toEqual(tariffComponents(T))
    expect(t?.source.reference).toBe('S.R.O. 279(I)/2026')
    expect(await fetchExportRate(config(), '2026-11-01')).toBeNull() // no official figure published yet
  })

  it('a normal signed-in user cannot add a tariff', async () => {
    const d = { ...draftFromTariff(T), versionLabel: label, effectiveFrom: '2026-10-01' }
    const { error } = await (await asUser(USER)).from('tariff_rules').insert(rowFromDraft(d, componentsFromDraft(d)!))
    expect(error?.code).toBe('42501')
  })

  it('admin: draft is invisible to the public; after publishing it replaces the old tariff', async () => {
    const admin = await asUser(ADMIN)
    const d = { ...draftFromTariff(T), versionLabel: label, effectiveFrom: '2026-10-01' }
    d.unprotected[7].rate = '49.99' // a fictional change, to tell versions apart
    const { data: inserted, error } = await admin.from('tariff_rules').insert(rowFromDraft(d, componentsFromDraft(d)!)).select('id').single()
    expect(error).toBeNull()

    // Draft: public still gets S.R.O. 279
    expect((await fetchPublishedTariff(config(), '2026-11-01'))?.source.reference).toBe('S.R.O. 279(I)/2026')

    // Publish (same calls as the admin page)
    expect((await admin.from('tariff_rules').update({ status: 'published' }).eq('id', inserted!.id)).error).toBeNull()
    await admin.from('tariff_rules').update({ status: 'superseded' }).eq('disco_code', 'PESCO').eq('category', 'residential').eq('status', 'published').lt('effective_from', '2026-10-01')

    const now = await fetchPublishedTariff(config(), '2026-11-01')
    expect(now?.source.reference).toBe(label)
    expect(now?.unprotected[7].rate).toBe(49.99)
    // Before the new version's start date, the old one still applies? No — it was superseded; the app then
    // falls back to its built-in tariff, which is the same S.R.O. 279.
    expect(await fetchPublishedTariff(config(), '2026-09-01')).toBeNull()

    // Clean up: restore S.R.O. 279 as the published version
    await admin.from('tariff_rules').delete().eq('id', inserted!.id)
    await admin.from('tariff_rules').update({ status: 'published' }).eq('version_label', 'S.R.O. 279(I)/2026')
    expect((await fetchPublishedTariff(config(), '2026-11-01'))?.source.reference).toBe('S.R.O. 279(I)/2026')
  })

  it('admin can record an official export rate; the public app then uses it', async () => {
    const admin = await asUser(ADMIN)
    await admin.from('regulatory_rules').update({ export_rate_pkr_per_kwh: 10.5 }).eq('regime', 'net_billing')
    expect((await fetchExportRate(config(), '2026-11-01'))?.rate).toBe(10.5)
    await admin.from('regulatory_rules').update({ export_rate_pkr_per_kwh: null }).eq('regime', 'net_billing')
    expect(await fetchExportRate(config(), '2026-11-01')).toBeNull()
  })
})
