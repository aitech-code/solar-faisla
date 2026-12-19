/*
  Agent tools. The language model decides WHICH tool to call and with what
  inputs; every number comes from the app's tested engine, never from the model.
  Runs in the Cloudflare Worker (and in unit tests) — no browser APIs here.
*/
import { CITIES, DISCOS, findCity, isCityId, solarFor } from '../data/cities'
import { NEPRA_PROSUMER_2026 } from '../data/regulations'
import { EXPORT_RATE_INFO, PESCO_RESIDENTIAL_FEB_2026 as TARIFF } from '../data/tariffs'
import { analyzeConsumption, MONTHS_IN_YEAR } from '../engine/consumption'
import { runScenario } from '../engine/finance'
import { analyzeQuote } from '../engine/quotes'
import { sizeSystem } from '../engine/sizing'
import { translations, type TranslationKey } from '../i18n/translations'
import { findingText } from '../lib/findingText'
import { DEFAULT_FINANCE_FORM } from '../lib/financeForm'
import { searchKnowledge } from './knowledge'
import { normalizeQuoteReading } from './quoteExtract'

export interface ToolDefinition {
  type: 'function'
  function: { name: string; description: string; parameters: Record<string, unknown> }
}

const monthsSchema = {
  type: 'array',
  items: { type: ['number', 'null'] },
  minItems: 12,
  maxItems: 12,
  description: 'Units (kWh) for January..December in that order; null for an unknown month.',
}
const phaseSchema = { type: 'string', enum: ['single', 'three', 'unknown'] }

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'size_system',
      description: 'Size a rooftop solar system from 12 months of electricity units, using official PVGIS solar data for the city and the NEPRA 2026 rules. Returns kWp, panel count, yearly generation, roof area and net-billing eligibility.',
      parameters: {
        type: 'object',
        properties: {
          monthly_units: monthsSchema,
          city_id: { type: 'string', description: `One of: ${CITIES.map((c) => c.id).join(', ')}` },
          phase: phaseSchema,
          sanctioned_load_kw: { type: ['number', 'null'] },
          roof_area_sqft: { type: ['number', 'null'] },
          panel_watt: { type: ['number', 'null'], description: 'Panel size in W; default 550.' },
        },
        required: ['monthly_units', 'city_id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'estimate_savings',
      description: 'Estimate yearly bills with and without solar and the payback, using the official residential tariff (taxes excluded) and the NEPRA 2026 net-billing rules.',
      parameters: {
        type: 'object',
        properties: {
          monthly_units: monthsSchema,
          city_id: { type: 'string' },
          phase: phaseSchema,
          sanctioned_load_kw: { type: 'number' },
          system_kwp: { type: 'number' },
          cost_rs: { type: ['number', 'null'], description: 'Total system price in Rs, if known.' },
          battery_kwh: { type: ['number', 'null'] },
        },
        required: ['monthly_units', 'city_id', 'sanctioned_load_kw', 'system_kwp'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'check_quote',
      description: "Audit an installer's quotation with the app's rule checks (maths, sizes vs sanctioned load, missing brands/models/warranties, net-billing paperwork, advance, validity). Pass the quotation details you have.",
      parameters: {
        type: 'object',
        properties: {
          quote: { type: 'object', description: 'Same shape as the quotation reader output: grandTotalRs, statedSystemKW, panel{brand,model,watt,qty,amountRs,productWarrantyYears,performanceWarrantyYears}, inverter{brand,model,kW,phase,warrantyYears,amountRs}, battery{included,brand,kWh,warrantyYears,amountRs}, netBillingMentioned, netBillingPaperworkIncluded, advancePct, validUntil, ...' },
          phase: phaseSchema,
          sanctioned_load_kw: { type: ['number', 'null'] },
          suggested_kwp: { type: ['number', 'null'], description: 'kWp from size_system, if known.' },
        },
        required: ['quote'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'lookup_rules',
      description: 'Search the official rules and tariff facts (NEPRA Prosumer Regulations 2026, S.R.O. 279(I)/2026 tariff). Always use this before stating any rule, rate or eligibility condition; cite the returned id and source.',
      parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_cities',
      description: 'List the supported cities with their electricity company and yearly solar output per kWp.',
      parameters: { type: 'object', properties: {} },
    },
  },
]

// ----------------------------------------------------------------- helpers
type Args = Record<string, unknown>
const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const phaseOf = (v: unknown): 'single' | 'three' | null => (v === 'single' || v === 'three' ? v : null)

function readMonths(v: unknown): (number | null)[] {
  if (!Array.isArray(v) || v.length !== MONTHS_IN_YEAR) throw new ToolInputError('monthly_units must be 12 values (January..December).')
  return v.map((x) => (x === null ? null : n(x)))
}
function readCity(v: unknown): string {
  if (!isCityId(v)) throw new ToolInputError(`Unknown city_id. Use one of: ${CITIES.map((c) => c.id).join(', ')}`)
  return v
}

export class ToolInputError extends Error {}

const en = translations.en
const t = (key: TranslationKey, values?: Record<string, string | number>) =>
  (en[key] ?? key).replace(/\{(\w+)\}/g, (m, k: string) => (values && k in values ? String(values[k]) : m))

// ------------------------------------------------------------------- tools
export function sizeSystemTool(a: Args) {
  const months = readMonths(a.monthly_units)
  const cityId = readCity(a.city_id)
  const solar = solarFor(cityId)
  if (!solar) throw new ToolInputError('No solar data for that city.')
  const c = analyzeConsumption(months)
  if (!c.ok) return { ok: false, reason: c.error.code, note: 'Need at least 6 known months of units.' }
  const s = sizeSystem({
    annualKWh: c.value.annualKWh,
    monthlyYield: solar.monthlyKWhPerKWp,
    extraShadingLossPct: 0,
    targetCoveragePct: 100,
    panelWatt: n(a.panel_watt) ?? 550,
    sanctionedLoadKW: n(a.sanctioned_load_kw),
    connectionPhase: phaseOf(a.phase),
    roofAreaSqFt: n(a.roof_area_sqft),
    sqFtPerKWp: 80,
    rule: NEPRA_PROSUMER_2026,
  })
  const city = findCity(cityId)
  return {
    ok: true,
    city: city.en,
    company: DISCOS[city.disco].en,
    annual_units: c.value.annualKWh,
    estimated_months: c.value.estimated.filter(Boolean).length,
    system_kwp: s.systemKWp,
    panels: s.panelCount,
    panel_watt: n(a.panel_watt) ?? 550,
    limited_by: s.limitedBy,
    yearly_generation_kwh: s.annualGenerationKWh,
    coverage_pct: s.coveragePct,
    roof_needed_sqft: s.roofNeededSqFt,
    net_billing_eligible: s.netBilling.eligible,
    net_billing_issues: s.netBilling.issues,
    solar_data: `${solar.dataSource}, ${solar.annualKWhPerKWp} kWh per kWp per year`,
    assumptions: 'No extra shading; 80 sq ft of roof per kWp; panel 550 W unless given.',
  }
}

export function estimateSavingsTool(a: Args) {
  const months = readMonths(a.monthly_units)
  const cityId = readCity(a.city_id)
  const solar = solarFor(cityId)
  if (!solar) throw new ToolInputError('No solar data for that city.')
  const c = analyzeConsumption(months)
  if (!c.ok) return { ok: false, reason: c.error.code }
  const load = n(a.sanctioned_load_kw)
  const kwp = n(a.system_kwp)
  if (!load || load <= 0 || !kwp || kwp <= 0) throw new ToolInputError('sanctioned_load_kw and system_kwp must be positive numbers.')
  const phase = phaseOf(a.phase)
  const overLoad = kwp > load * NEPRA_PROSUMER_2026.maxSystemVsSanctionedLoad + 1e-9
  const regime = phase !== null && NEPRA_PROSUMER_2026.eligiblePhases.includes(phase) && !overLoad ? 'net_billing' : 'no_export'
  const d = DEFAULT_FINANCE_FORM
  const battery = n(a.battery_kwh) ?? 0
  const r = runScenario(
    c.value.monthlyKWh,
    { systemKWp: kwp, batteryUsableKWh: battery * (Number(d.batteryUsablePct) / 100), costRs: n(a.cost_rs), regime },
    {
      billing: { category: 'unprotected', sanctionedLoadKW: load, phase: phase ?? 'single', peakShare: Number(d.peakPct) / 100 },
      calibrationFactor: 1,
      exportRatePerKWh: EXPORT_RATE_INFO.defaultRate,
      balance: { daytimeShare: Number(d.daytimePct) / 100, batteryEfficiency: Number(d.batteryEfficiencyPct) / 100 },
      monthlyYield: solar.monthlyKWhPerKWp,
      extraShadingLossPct: 0,
      years: Number(d.years),
      degradationPct: Number(d.degradationPct),
      priceIncreasePct: Number(d.priceIncreasePct),
    },
    TARIFF,
  )
  return {
    ok: true,
    regime,
    regime_reason: regime === 'net_billing' ? 'three-phase and within sanctioned load' : overLoad ? 'system larger than sanctioned load (NEPRA reg 3(2))' : 'not a three-phase connection, so no export payment (NEPRA reg 2(1)(v))',
    year1_bill_without_solar_rs: r.year1BillWithout,
    year1_bill_with_solar_rs: r.year1BillWith,
    year1_savings_rs: r.year1Savings,
    payback_years: r.paybackYears,
    year1_export_kwh: r.year1ExportKWh,
    year1_wasted_kwh: r.year1WastedKWh,
    assumptions: `Official residential tariff ${TARIFF.source.reference}, unprotected category, taxes and fuel adjustment EXCLUDED (real bills are higher); export paid Rs ${EXPORT_RATE_INFO.defaultRate}/unit (news reports, unverified); ${d.daytimePct}% of units used in daytime; ${d.years} years; ${d.degradationPct}% panel loss per year; no electricity price rise.`,
  }
}

export function checkQuoteTool(a: Args) {
  const reading = normalizeQuoteReading(a.quote ?? {}, 'agent', 'Quotation')
  const today = new Date().toISOString().slice(0, 10)
  const analysis = analyzeQuote(reading.quote, {
    today,
    rule: NEPRA_PROSUMER_2026,
    connectionPhase: phaseOf(a.phase),
    sanctionedLoadKW: n(a.sanctioned_load_kw),
    suggestedKWp: n(a.suggested_kwp),
  })
  return {
    ok: true,
    summary: analysis.summary,
    findings: analysis.findings.map((f) => ({ severity: f.severity, code: f.code, text: findingText(f, t) })),
    note: 'Checks are review prompts based on the app rules; they are not a judgement of the installer.',
  }
}

export function lookupRulesTool(a: Args) {
  const query = typeof a.query === 'string' ? a.query.slice(0, 300) : ''
  const hits = searchKnowledge(query, 3)
  return hits.length
    ? { ok: true, results: hits.map((h) => ({ id: h.id, title: h.title, text: h.text, source: h.source })) }
    : { ok: true, results: [], note: 'Not covered by the app knowledge base. Say so and advise checking with the electricity company.' }
}

export function listCitiesTool() {
  return {
    ok: true,
    cities: CITIES.map((c) => ({ id: c.id, name: c.en, company: c.disco, kwh_per_kwp_year: solarFor(c.id)?.annualKWhPerKWp ?? null })),
  }
}

export function executeTool(name: string, args: Args): unknown {
  try {
    switch (name) {
      case 'size_system':
        return sizeSystemTool(args)
      case 'estimate_savings':
        return estimateSavingsTool(args)
      case 'check_quote':
        return checkQuoteTool(args)
      case 'lookup_rules':
        return lookupRulesTool(args)
      case 'list_cities':
        return listCitiesTool()
      default:
        return { ok: false, error: `Unknown tool ${name}` }
    }
  } catch (e) {
    return { ok: false, error: e instanceof ToolInputError ? e.message : 'The tool could not run with these inputs.' }
  }
}
