/*
  The only facts the AI agents may state about rules, tariffs and rates.
  Every entry carries its official source and location. The Rules Adviser
  answers from these entries and must cite their ids; anything not covered
  here is answered with "not covered — check with your electricity company".
*/
import { NEPRA_PROSUMER_2026 as R } from '../data/regulations'
import { EXPORT_RATE_INFO, PESCO_RESIDENTIAL_FEB_2026 as T } from '../data/tariffs'

export interface KnowledgeEntry {
  id: string
  title: string
  text: string
  source: string
  keywords: string[]
}

const NEPRA = `${R.source.title}, ${R.source.reference} (${R.source.documentDate})`
const SRO = `${T.source.reference} (${T.source.documentDate}), ${T.source.location}`

const slabText = (label: string, slabs: { upTo: number | null; rate: number; fixedPerKW: number }[]) =>
  `${label}: ` +
  slabs
    .map((s, i) => {
      const from = i === 0 ? 1 : (slabs[i - 1].upTo ?? 0) + 1
      const range = s.upTo === null ? `above ${from - 1} units` : `${from}-${s.upTo} units`
      return `${range} Rs ${s.rate}/unit${s.fixedPerKW ? ` + Rs ${s.fixedPerKW} per kW of sanctioned load per month` : ''}`
    })
    .join('; ')

export const KNOWLEDGE: KnowledgeEntry[] = [
  {
    id: 'nepra-eligibility-phase',
    title: 'Who can apply for net billing',
    text: 'Only three-phase (400 V) or 11 kV consumers can apply to become a prosumer. Single-phase consumers cannot get net billing.',
    source: `${NEPRA}, regulation 2(1)(v)`,
    keywords: ['single', 'phase', 'three', 'eligible', 'apply', 'who', 'net billing', 'net metering', 'prosumer'],
  },
  {
    id: 'nepra-size-limit',
    title: 'Maximum system size',
    text: 'The solar system capacity may not exceed the sanctioned load of the connection. A system larger than the sanctioned load cannot get net billing unless the load is increased first.',
    source: `${NEPRA}, regulation 3(2)`,
    keywords: ['size', 'sanctioned', 'load', 'kw', 'bigger', 'larger', 'maximum', 'limit', 'capacity'],
  },
  {
    id: 'nepra-system-range',
    title: 'System size range',
    text: `Distributed generation facilities from ${R.minSystemKW} kW up to ${R.maxSystemKW} kW (1 MW) are covered. A load-flow study is required from ${R.loadFlowStudyFromKW} kW.`,
    source: `${NEPRA}, regulations 2(1)(ix) and 3(3)`,
    keywords: ['minimum', 'maximum', '1 mw', 'load flow', 'study', 'range', 'small'],
  },
  {
    id: 'nepra-transformer',
    title: 'Transformer capacity limit',
    text: `The electricity company does not accept new applications when solar connected to the distribution transformer has reached ${R.transformerCapPct}% of the transformer's capacity.`,
    source: `${NEPRA}, regulation 3(5)`,
    keywords: ['transformer', 'refuse', 'reject', 'capacity', '80', 'full'],
  },
  {
    id: 'nepra-billing',
    title: 'How imports and exports are priced',
    text: 'Units bought from the grid are billed at the normal applicable tariff. Units sent to the grid are paid at the national average energy purchase price. The regulations do not state a rupee figure for it.',
    source: `${NEPRA}, regulation 14(1)`,
    keywords: ['export', 'sell', 'buyback', 'price', 'rate', 'paid', 'import', 'billing', 'units sent', 'net billing'],
  },
  {
    id: 'export-rate-reported',
    title: 'Export rate figure (not official)',
    text: `No official rupee figure for the national average energy purchase price was found. News reports say about Rs ${EXPORT_RATE_INFO.reportedRange[0]}-${EXPORT_RATE_INFO.reportedRange[1]} per unit. Treat it as unverified and confirm with the electricity company.`,
    source: EXPORT_RATE_INFO.source,
    keywords: ['export', 'rate', 'rs 10', 'buyback', 'sell', 'how much', 'per unit'],
  },
  {
    id: 'nepra-credit',
    title: 'Surplus credit',
    text: 'If the value of units exported is more than the value of units imported, the difference is carried to the next bill or paid quarterly.',
    source: `${NEPRA}, regulation 14(2)`,
    keywords: ['credit', 'surplus', 'negative', 'refund', 'quarterly', 'carry'],
  },
  {
    id: 'nepra-agreement',
    title: 'Agreement term',
    text: `The prosumer agreement lasts ${R.agreementYears} years and may be renewed.`,
    source: `${NEPRA}, regulation 7`,
    keywords: ['agreement', 'term', 'years', 'renew', 'contract', 'duration'],
  },
  {
    id: 'nepra-equipment',
    title: 'Equipment requirements',
    text: 'Grid-connected inverters must comply with UL 1741. A manual disconnect device with a visible break is required.',
    source: `${NEPRA}, regulations 9(4) and 9(5)`,
    keywords: ['inverter', 'ul 1741', 'standard', 'disconnect', 'switch', 'equipment', 'certified'],
  },
  {
    id: 'nepra-existing',
    title: 'Existing net-metering customers',
    text: 'Existing net-metering agreements continue and are billed at the national average power purchase price until they expire.',
    source: `${NEPRA}, regulation 21(2)`,
    keywords: ['existing', 'old', 'net metering', 'current', 'already', 'expire'],
  },
  {
    id: 'tariff-scope',
    title: 'Who the residential tariff applies to',
    text: 'The same residential rates and fixed charges apply to all government distribution companies (XWDISCOs such as PESCO, LESCO, IESCO, MEPCO, FESCO, GEPCO, HESCO, SEPCO, QESCO, TESCO, HAZECO) and to K-Electric. Rates exclude taxes, duty and fuel price adjustment.',
    source: SRO,
    keywords: ['tariff', 'rate', 'k-electric', 'karachi', 'lesco', 'pesco', 'disco', 'nationwide', 'same', 'taxes'],
  },
  {
    id: 'tariff-slabs',
    title: 'Residential slab rates',
    text: [slabText('Lifeline (up to 100 units)', T.lifeline), slabText('Protected', T.protected), slabText('Unprotected', T.unprotected)].join('. ') +
      '. Only protected consumers get the benefit of one previous slab; others pay all units at the rate of the slab reached.',
    source: SRO,
    keywords: ['slab', 'rate', 'per unit', 'protected', 'unprotected', 'lifeline', 'tariff', 'price', 'fixed charge'],
  },
  {
    id: 'tariff-tou',
    title: 'Time-of-use (5 kW and above)',
    text: `Connections with sanctioned load of ${T.touFromSanctionedKW} kW and above are billed time-of-use: peak Rs ${T.tou.peak}/unit, off-peak Rs ${T.tou.offPeak}/unit, fixed Rs ${T.tou.fixedPerKW} per kW on ${T.tou.fixedLoadShare * 100}% of sanctioned load (or maximum demand if higher).`,
    source: SRO,
    keywords: ['tou', 'time of use', 'peak', 'off-peak', '5 kw', 'evening'],
  },
  {
    id: 'tariff-minimum',
    title: 'Minimum charge',
    text: `Where no fixed charge applies, the minimum monthly charge is Rs ${T.minimumCharge.single} (single-phase) or Rs ${T.minimumCharge.three} (three-phase).`,
    source: SRO,
    keywords: ['minimum', 'charge', 'lowest bill'],
  },
  {
    id: 'slab-change-announced',
    title: 'Announced change to slabs (not yet notified)',
    text: 'In October 2026 the government said it would end the 200-unit slab system. Nothing had been notified at the time of the app version; the tariff above remains the notified one.',
    source: 'Dawn, 27 Oct 2026 (news report, not an official notification)',
    keywords: ['change', 'slab', 'new tariff', 'announced', '200 unit', 'future'],
  },
]

/** Simple keyword ranking (no embeddings needed for ~15 entries). */
export function searchKnowledge(query: string, limit = 4): KnowledgeEntry[] {
  const q = query.toLowerCase()
  const words = q.split(/[^a-z0-9.-]+/).filter((w) => w.length > 2)
  const scored = KNOWLEDGE.map((e) => {
    let score = 0
    for (const k of e.keywords) if (q.includes(k)) score += 3
    const hay = `${e.title} ${e.text}`.toLowerCase()
    for (const w of words) if (hay.includes(w)) score += 1
    return { e, score }
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map((x) => x.e)
}

export function findKnowledge(id: string): KnowledgeEntry | undefined {
  return KNOWLEDGE.find((e) => e.id === id)
}
