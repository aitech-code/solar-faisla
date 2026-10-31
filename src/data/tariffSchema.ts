/*
  Checks a tariff stored in the database before the app uses it.
  The rates live in tariff_rules.components (JSON); the source and status live
  in the table's own columns. Anything malformed is REJECTED, and the app then
  keeps using the built-in verified tariff — it never calculates with broken data.
*/
import type { ResidentialTariff, Slab } from './tariffs'

export type TariffComponents = Pick<
  ResidentialTariff,
  'lifeline' | 'protected' | 'unprotected' | 'touFromSanctionedKW' | 'tou' | 'minimumCharge'
>

const isNum = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max

function parseSlabs(raw: unknown, opts: { minLength: number; maxLength: number; lastOpen: boolean }): Slab[] | null {
  if (!Array.isArray(raw) || raw.length < opts.minLength || raw.length > opts.maxLength) return null
  const out: Slab[] = []
  let previous = 0
  for (let i = 0; i < raw.length; i++) {
    const s = raw[i] as Record<string, unknown> | null
    if (!s || typeof s !== 'object') return null
    const last = i === raw.length - 1
    const upTo = s.upTo
    if (upTo === null) {
      if (!last || !opts.lastOpen) return null
    } else if (!isNum(upTo, 1, 100000) || !Number.isInteger(upTo) || upTo <= previous) {
      return null
    } else if (last && opts.lastOpen) {
      return null // the last unprotected slab must be open-ended ("above N units")
    }
    if (!isNum(s.rate, 0.01, 200) || !isNum(s.fixedPerKW, 0, 5000)) return null
    out.push({ upTo: upTo as number | null, rate: s.rate, fixedPerKW: s.fixedPerKW })
    if (typeof upTo === 'number') previous = upTo
  }
  return out
}

export function parseTariffComponents(raw: unknown): TariffComponents | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const c = raw as Record<string, unknown>
  const lifeline = parseSlabs(c.lifeline, { minLength: 1, maxLength: 3, lastOpen: false })
  const protectedSlabs = parseSlabs(c.protected, { minLength: 2, maxLength: 2, lastOpen: false }) // billing uses exactly 2
  const unprotected = parseSlabs(c.unprotected, { minLength: 2, maxLength: 15, lastOpen: true })
  const tou = c.tou as Record<string, unknown> | undefined
  const min = c.minimumCharge as Record<string, unknown> | undefined
  if (!lifeline || !protectedSlabs || !unprotected || !tou || !min) return null
  if (!isNum(c.touFromSanctionedKW, 1, 100)) return null
  if (!isNum(tou.peak, 0.01, 200) || !isNum(tou.offPeak, 0.01, 200) || !isNum(tou.fixedPerKW, 0, 5000)) return null
  if (!isNum(tou.fixedLoadShare, 0.01, 1)) return null
  if (!isNum(min.single, 0, 10000) || !isNum(min.three, 0, 10000)) return null
  return {
    lifeline,
    protected: protectedSlabs,
    unprotected,
    touFromSanctionedKW: c.touFromSanctionedKW,
    tou: { peak: tou.peak, offPeak: tou.offPeak, fixedPerKW: tou.fixedPerKW, fixedLoadShare: tou.fixedLoadShare },
    minimumCharge: { single: min.single, three: min.three },
  }
}

export function tariffComponents(t: ResidentialTariff): TariffComponents {
  return {
    lifeline: t.lifeline,
    protected: t.protected,
    unprotected: t.unprotected,
    touFromSanctionedKW: t.touFromSanctionedKW,
    tou: t.tou,
    minimumCharge: t.minimumCharge,
  }
}

/** A row of public.tariff_rules, as the database returns it. */
export interface TariffRow {
  id: string
  disco_code: string
  version_label: string
  components: unknown
  effective_from: string
  source_title: string | null
  source_url: string | null
  source_document_date: string | null
  verification_status: 'verified' | 'unverified'
  verified_at: string | null
  notes: string | null
  status: 'draft' | 'published' | 'superseded'
}

export function tariffFromRow(row: TariffRow): ResidentialTariff | null {
  const c = parseTariffComponents(row.components)
  if (!c || typeof row.id !== 'string' || typeof row.effective_from !== 'string') return null
  return {
    id: row.id,
    name: row.version_label,
    discos: [row.disco_code],
    effectiveFrom: row.effective_from,
    source: {
      title: row.source_title ?? 'Not stated',
      reference: row.version_label,
      documentDate: row.source_document_date ?? '',
      location: row.notes ?? '',
    },
    verification: {
      status: row.verification_status === 'verified' ? 'verified' : 'unverified',
      checkedOn: row.verified_at?.slice(0, 10) ?? '',
      method: 'Published by the Solar Faisla administrator',
    },
    ...c,
  }
}
