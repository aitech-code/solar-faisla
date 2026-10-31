import { describe, expect, it } from 'vitest'
import { PESCO_RESIDENTIAL_FEB_2026 as T } from '../data/tariffs'
import { tariffComponents } from '../data/tariffSchema'
import { componentsFromDraft, draftFromTariff, draftProblems, rowFromDraft } from './tariffDraft'

const ready = () => ({ ...draftFromTariff(T), versionLabel: 'S.R.O. TEST/2026 (fictional)', effectiveFrom: '2026-12-15' })

describe('admin tariff draft', () => {
  it('round-trips the current tariff exactly (text fields → components)', () => {
    expect(componentsFromDraft(draftFromTariff(T))).toEqual(tariffComponents(T))
  })
  it('new versions start with empty source fields and unverified', () => {
    const d = draftFromTariff(T)
    expect([d.versionLabel, d.sourceTitle, d.documentDate, d.verified]).toEqual(['', '', '', false])
  })
  it('lists what stops saving', () => {
    expect(draftProblems(draftFromTariff(T))).toEqual(['version', 'date'])
    expect(draftProblems(ready())).toEqual([])
    const bad = ready()
    bad.unprotected[0].rate = 'abc'
    expect(draftProblems(bad)).toContain('rates')
    expect(draftProblems({ ...ready(), verified: true })).toContain('source_for_verified')
    expect(draftProblems({ ...ready(), sourceUrl: 'http://insecure.example' })).toContain('url')
  })
  it('example: the announced slab change (protected up to 250 units) is accepted', () => {
    const d = ready()
    d.protected[1].upTo = '250'
    expect(componentsFromDraft(d)?.protected[1].upTo).toBe(250)
  })
  it('always saves as a draft; verified needs source + date', () => {
    const d = { ...ready(), verified: true, sourceTitle: 'TEST notification', documentDate: '2026-12-10' }
    const row = rowFromDraft(d, componentsFromDraft(d)!)
    expect(row.status).toBe('draft')
    expect(row.verification_status).toBe('verified')
    expect(row.verified_at).not.toBeNull()
  })
})
