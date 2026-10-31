/*
  Pure helpers for the admin tariff editor: text fields ↔ tariff components.
  Every save goes through parseTariffComponents, the same check the public app
  uses, so a tariff that the app would reject can never be published.
*/
import type { ResidentialTariff, Slab } from '../data/tariffs'
import { parseTariffComponents, type TariffComponents } from '../data/tariffSchema'

export interface SlabText {
  upTo: string // '' = open-ended (only the last unprotected slab)
  rate: string
  fixedPerKW: string
}

export interface TariffDraft {
  versionLabel: string
  effectiveFrom: string
  sourceTitle: string
  sourceUrl: string
  documentDate: string
  notes: string
  verified: boolean
  lifeline: SlabText[]
  protected: SlabText[]
  unprotected: SlabText[]
  touFromSanctionedKW: string
  touPeak: string
  touOffPeak: string
  touFixedPerKW: string
  touFixedLoadSharePct: string
  minSingle: string
  minThree: string
}

const slabText = (s: Slab): SlabText => ({ upTo: s.upTo === null ? '' : String(s.upTo), rate: String(s.rate), fixedPerKW: String(s.fixedPerKW) })

/** Start a new version from an existing tariff (all source fields cleared: a new document needs its own source). */
export function draftFromTariff(t: ResidentialTariff): TariffDraft {
  return {
    versionLabel: '',
    effectiveFrom: '',
    sourceTitle: '',
    sourceUrl: '',
    documentDate: '',
    notes: '',
    verified: false,
    lifeline: t.lifeline.map(slabText),
    protected: t.protected.map(slabText),
    unprotected: t.unprotected.map(slabText),
    touFromSanctionedKW: String(t.touFromSanctionedKW),
    touPeak: String(t.tou.peak),
    touOffPeak: String(t.tou.offPeak),
    touFixedPerKW: String(t.tou.fixedPerKW),
    touFixedLoadSharePct: String(t.tou.fixedLoadShare * 100),
    minSingle: String(t.minimumCharge.single),
    minThree: String(t.minimumCharge.three),
  }
}

const n = (s: string): number => (s.trim() === '' ? NaN : Number(s.replace(/,/g, '').trim()))
const slabs = (xs: SlabText[]) => xs.map((s) => ({ upTo: s.upTo.trim() === '' ? null : n(s.upTo), rate: n(s.rate), fixedPerKW: n(s.fixedPerKW) }))

export function componentsFromDraft(d: TariffDraft): TariffComponents | null {
  return parseTariffComponents({
    lifeline: slabs(d.lifeline),
    protected: slabs(d.protected),
    unprotected: slabs(d.unprotected),
    touFromSanctionedKW: n(d.touFromSanctionedKW),
    tou: { peak: n(d.touPeak), offPeak: n(d.touOffPeak), fixedPerKW: n(d.touFixedPerKW), fixedLoadShare: n(d.touFixedLoadSharePct) / 100 },
    minimumCharge: { single: n(d.minSingle), three: n(d.minThree) },
  })
}

export type DraftProblem = 'version' | 'date' | 'rates' | 'source_for_verified' | 'url'

/** Problems that stop saving. Mirrors the database's own CHECK rules. */
export function draftProblems(d: TariffDraft): DraftProblem[] {
  const p: DraftProblem[] = []
  if (d.versionLabel.trim().length < 2) p.push('version')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.effectiveFrom)) p.push('date')
  if (!componentsFromDraft(d)) p.push('rates')
  if (d.verified && (d.sourceTitle.trim().length < 3 || !/^\d{4}-\d{2}-\d{2}$/.test(d.documentDate))) p.push('source_for_verified')
  if (d.sourceUrl.trim() && !/^https:\/\//.test(d.sourceUrl.trim())) p.push('url')
  return p
}

/** The row to insert into public.tariff_rules (always as a DRAFT first). */
export function rowFromDraft(d: TariffDraft, components: TariffComponents) {
  return {
    disco_code: 'PESCO',
    category: 'residential',
    version_label: d.versionLabel.trim(),
    components,
    effective_from: d.effectiveFrom,
    source_title: d.sourceTitle.trim() || null,
    source_url: d.sourceUrl.trim() || null,
    source_document_date: d.documentDate || null,
    notes: d.notes.trim() || null,
    status: 'draft' as const,
    verification_status: d.verified ? ('verified' as const) : ('unverified' as const),
    verified_at: d.verified ? new Date().toISOString() : null,
  }
}
