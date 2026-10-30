import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { NEPRA_PROSUMER_2026 } from '../data/regulations'
import { PESHAWAR_SOLAR } from '../data/solarResource'
import {
  analyzeQuote,
  emptyQuote,
  MAX_QUOTES,
  num,
  QUOTES_STORAGE_KEY,
  restoreQuotes,
  type Finding,
  type Quote,
  type QuoteAnalysis,
  type QuoteContext,
  type TriState,
} from '../engine/quotes'
import type { TranslationKey } from '../i18n/translations'
import { useLanguage } from '../i18n/useLanguage'
import { evaluateForm, loadStoredForm, parseField } from '../lib/calculatorForm'

// FICTIONAL example quotes, for trying the page. Clearly labelled in the UI.
function demoQuotes(): Quote[] {
  return [
    {
      ...emptyQuote('demo-x', 'Installer X (fictional)'),
      validUntil: '2099-12-31',
      statedSystemKW: '5',
      grandTotal: '700,000',
      panelBrand: 'Brand P',
      panelModel: 'P-555',
      panelWatt: '555',
      panelQty: '9',
      panelAmount: '250,000',
      panelProductWarranty: '12',
      panelPerformanceWarranty: '25',
      inverterBrand: 'Brand I',
      inverterModel: 'I-6K',
      inverterKW: '6',
      inverterPhase: 'single',
      inverterWarranty: '5',
      inverterAmount: '200,000',
      structureDetails: 'Galvanised iron, elevated',
      structureAmount: '60,000',
      electricalAmount: '90,000',
      cableLengthStated: true,
      breakerBrandsStated: true,
      earthingIncluded: 'yes',
      earthingAmount: '40,000',
      installationAmount: '60,000',
      netBillingPromised: true,
      netBillingPaperworkIncluded: 'yes',
      advancePct: '50',
      afterSalesMonths: '12',
      workmanshipWarrantyYears: '1',
    },
    {
      ...emptyQuote('demo-y', 'Installer Y (fictional)'),
      statedSystemKW: '6',
      grandTotal: '640,000',
      panelBrand: 'Brand Q',
      panelWatt: '580',
      panelQty: '10',
      panelOrEquivalent: true,
      panelAmount: '260,000',
      panelProductWarranty: '10-12',
      inverterBrand: 'Brand J',
      inverterKW: '5',
      inverterWarranty: 'as per company policy',
      inverterAmount: '170,000',
      structureAmount: '50,000',
      electricalAmount: '70,000',
      installationAmount: '50,000',
      netBillingPromised: true,
      advancePct: '80',
      afterSalesMonths: '3',
      priceMayChange: true,
    },
  ]
}

function loadQuotes(): Quote[] {
  try {
    return restoreQuotes(window.localStorage.getItem(QUOTES_STORAGE_KEY))
  } catch {
    return []
  }
}

const fmt = (n: number, d = 0) => new Intl.NumberFormat('en-US', { maximumFractionDigits: d }).format(n)
const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

type StringKey = { [K in keyof Quote]: Quote[K] extends string ? K : never }[keyof Quote]
type BoolKey = { [K in keyof Quote]: Quote[K] extends boolean ? K : never }[keyof Quote]
type TriKey = 'earthingIncluded' | 'netBillingPaperworkIncluded'

const MONEY_OR_NUMBER = new Set<StringKey>([
  'statedSystemKW', 'grandTotal', 'panelWatt', 'panelQty', 'panelRate', 'panelAmount', 'inverterKW', 'inverterAmount',
  'batteryKWh', 'batteryAmount', 'structureAmount', 'electricalAmount', 'earthingAmount', 'installationAmount',
  'otherAmount', 'advancePct', 'afterSalesMonths', 'workmanshipWarrantyYears',
])

export function QuotesPage() {
  const { t } = useLanguage()
  const [quotes, setQuotes] = useState<Quote[]>(loadQuotes)
  const [selectedId, setSelectedId] = useState<string | null>(() => quotes[0]?.id ?? null)
  const [demoShown, setDemoShown] = useState(false)

  useEffect(() => {
    try {
      window.localStorage.setItem(QUOTES_STORAGE_KEY, JSON.stringify(quotes))
    } catch {
      // storage unavailable: the page still works for this visit
    }
  }, [quotes])

  // What we know about the house, from the calculator (same device).
  const context: QuoteContext = useMemo(() => {
    const form = loadStoredForm()
    const solar = PESHAWAR_SOLAR.status === 'ok' ? PESHAWAR_SOLAR.data : null
    const evaluation = evaluateForm(form, solar, NEPRA_PROSUMER_2026)
    const load = parseField(form.sanctionedLoadKW)
    return {
      today: todayIso(),
      rule: NEPRA_PROSUMER_2026,
      connectionPhase: form.phase === 'unknown' ? null : form.phase,
      sanctionedLoadKW: load.kind === 'number' && load.value > 0 ? load.value : null,
      suggestedKWp: evaluation.sizing && evaluation.sizing.systemKWp > 0 ? evaluation.sizing.systemKWp : null,
    }
  }, [])

  const analyses = useMemo(() => quotes.map((q) => analyzeQuote(q, context)), [quotes, context])
  const selected = quotes.find((q) => q.id === selectedId) ?? null

  const updateSelected = (patch: Partial<Quote>) =>
    setQuotes((all) => all.map((q) => (q.id === selectedId ? { ...q, ...patch } : q)))

  const addQuote = () => {
    if (quotes.length >= MAX_QUOTES) return
    const id = `q-${Date.now().toString(36)}`
    setQuotes((all) => [...all, emptyQuote(id, t('q_defaultLabel', { n: all.length + 1 }))])
    setSelectedId(id)
  }
  const deleteSelected = () => {
    const rest = quotes.filter((q) => q.id !== selectedId)
    setQuotes(rest)
    setSelectedId(rest[0]?.id ?? null)
  }
  const loadDemo = () => {
    const demo = demoQuotes()
    setQuotes(demo)
    setSelectedId(demo[0].id)
    setDemoShown(true)
  }

  // ---------- small field helpers ----------
  const text = (key: StringKey, labelKey: TranslationKey, opts: { hint?: TranslationKey; type?: 'date' } = {}) => {
    const id = `qf-${key}`
    const value = selected ? selected[key] : ''
    const numeric = MONEY_OR_NUMBER.has(key)
    const bad = numeric && value.trim() !== '' && num(value) === null
    return (
      <div>
        <label htmlFor={id} className="block text-sm font-semibold text-slate-800">
          {t(labelKey)}
        </label>
        <input
          id={id}
          type={opts.type ?? 'text'}
          inputMode={numeric ? 'decimal' : undefined}
          dir={numeric || opts.type === 'date' ? 'ltr' : undefined}
          autoComplete="off"
          maxLength={120}
          value={value}
          onChange={(e) => updateSelected({ [key]: e.target.value } as Partial<Quote>)}
          aria-invalid={bad}
          aria-describedby={opts.hint || bad ? `${id}-hint` : undefined}
          className={
            'mt-1 block w-full rounded-lg border bg-white px-3 py-2 text-base ' +
            (bad ? 'border-red-600 ring-1 ring-red-600' : 'border-slate-300')
          }
        />
        {(opts.hint || bad) && (
          <p id={`${id}-hint`} className={'mt-1 text-xs ' + (bad ? 'font-semibold text-red-700' : 'text-slate-600')}>
            {bad ? t('q_fieldBad') : opts.hint ? t(opts.hint) : null}
          </p>
        )}
      </div>
    )
  }
  const check = (key: BoolKey, labelKey: TranslationKey) => (
    <label className="flex min-h-11 items-center gap-2 text-sm text-slate-800">
      <input
        type="checkbox"
        className="h-5 w-5"
        checked={selected ? selected[key] : false}
        onChange={(e) => updateSelected({ [key]: e.target.checked } as Partial<Quote>)}
      />
      {t(labelKey)}
    </label>
  )
  const tri = (key: TriKey, labelKey: TranslationKey) => (
    <fieldset>
      <legend className="text-sm font-semibold text-slate-800">{t(labelKey)}</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        {(['yes', 'no', 'unknown'] as TriState[]).map((v) => (
          <label key={v} className="flex min-h-10 items-center gap-1 rounded-lg border border-slate-300 px-3 text-sm">
            <input type="radio" name={key} checked={selected?.[key] === v} onChange={() => updateSelected({ [key]: v } as Partial<Quote>)} />
            {t(`q_tri_${v}` as TranslationKey)}
          </label>
        ))}
      </div>
    </fieldset>
  )

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">{t('q_title')}</h1>
        <p className="mt-1 text-slate-700">{t('q_intro')}</p>
        <p className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{t('q_privacy')}</p>
      </header>

      <ContextCard context={context} />

      {/* Quote selector */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('q_editing')}>
        {quotes.map((q, i) => (
          <button
            key={q.id}
            type="button"
            aria-pressed={q.id === selectedId}
            onClick={() => setSelectedId(q.id)}
            className={
              'min-h-11 max-w-[14rem] truncate rounded-lg border px-3 font-semibold ' +
              (q.id === selectedId ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white text-slate-800')
            }
          >
            {q.label.trim() || t('q_defaultLabel', { n: i + 1 })}
          </button>
        ))}
        {quotes.length < MAX_QUOTES && (
          <button type="button" onClick={addQuote} className="min-h-11 rounded-lg border border-dashed border-brand-600 px-3 font-semibold text-brand-700">
            + {t('q_add')}
          </button>
        )}
        <button type="button" onClick={loadDemo} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-brand-700 underline">
          {t('q_demo')}
        </button>
      </div>
      <p className="text-xs text-slate-500">{t('q_max', { max: MAX_QUOTES })}</p>
      {demoShown && (
        <p role="status" className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">
          {t('q_demo_note')}
        </p>
      )}

      {quotes.length === 0 && <p className="rounded-xl bg-white p-4 text-slate-700 ring-1 ring-brand-100">{t('q_empty')}</p>}

      {selected && (
        <div className="space-y-4">
          <Section title={t('q_sec_basic')}>
            {text('label', 'q_label')}
            {text('quoteDate', 'q_quoteDate', { type: 'date' })}
            {text('validUntil', 'q_validUntil', { type: 'date' })}
            {text('statedSystemKW', 'q_statedKW')}
            {text('grandTotal', 'q_grandTotal')}
          </Section>
          <Section title={t('q_sec_panels')}>
            {text('panelBrand', 'q_brand')}
            {text('panelModel', 'q_model')}
            {text('panelWatt', 'q_panelWatt')}
            {text('panelQty', 'q_panelQty')}
            {text('panelRate', 'q_panelRate')}
            {text('panelAmount', 'q_amount')}
            {text('panelProductWarranty', 'q_productWarranty', { hint: 'q_warrantyHint' })}
            {text('panelPerformanceWarranty', 'q_performanceWarranty', { hint: 'q_warrantyHint' })}
            {check('panelOrEquivalent', 'q_orEquivalent')}
          </Section>
          <Section title={t('q_sec_inverter')}>
            {text('inverterBrand', 'q_brand')}
            {text('inverterModel', 'q_model')}
            {text('inverterKW', 'q_inverterKW')}
            <fieldset>
              <legend className="text-sm font-semibold text-slate-800">{t('q_inverterPhase')}</legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {(['single', 'three', 'unknown'] as const).map((v) => (
                  <label key={v} className="flex min-h-10 items-center gap-1 rounded-lg border border-slate-300 px-3 text-sm">
                    <input type="radio" name="inverterPhase" checked={selected.inverterPhase === v} onChange={() => updateSelected({ inverterPhase: v })} />
                    {t(`calc_phase_${v}` as TranslationKey)}
                  </label>
                ))}
              </div>
            </fieldset>
            {text('inverterWarranty', 'q_warranty', { hint: 'q_warrantyHint' })}
            {text('inverterAmount', 'q_amount')}
          </Section>
          <Section title={t('q_sec_battery')}>
            {check('hasBattery', 'q_hasBattery')}
            {selected.hasBattery && (
              <>
                {text('batteryBrand', 'q_brand')}
                {text('batteryModel', 'q_model')}
                {text('batteryKWh', 'q_batteryKWh')}
                {text('batteryWarranty', 'q_warranty', { hint: 'q_warrantyHint' })}
                {text('batteryAmount', 'q_amount')}
              </>
            )}
          </Section>
          <Section title={t('q_sec_other')}>
            {text('structureDetails', 'q_structureDetails')}
            {text('structureAmount', 'q_structureAmount')}
            {text('electricalAmount', 'q_electricalAmount')}
            {check('cableLengthStated', 'q_cableLength')}
            {check('breakerBrandsStated', 'q_breakerBrands')}
            {tri('earthingIncluded', 'q_earthing')}
            {text('earthingAmount', 'q_earthingAmount')}
            {text('installationAmount', 'q_installationAmount')}
            {text('otherAmount', 'q_otherAmount')}
          </Section>
          <Section title={t('q_sec_terms')}>
            {check('netBillingPromised', 'q_netPromised')}
            {tri('netBillingPaperworkIncluded', 'q_netPaperwork')}
            {text('advancePct', 'q_advance')}
            {text('afterSalesMonths', 'q_afterSales')}
            {text('workmanshipWarrantyYears', 'q_workmanship')}
            {check('priceMayChange', 'q_priceMayChange')}
          </Section>
          <button type="button" onClick={deleteSelected} className="min-h-11 rounded-lg border border-red-300 px-4 text-sm font-semibold text-red-700">
            {t('q_delete')}
          </button>
        </div>
      )}

      {quotes.length > 0 && <Comparison quotes={quotes} analyses={analyses} />}

      {quotes.map((q, i) => (
        <Findings key={q.id} label={q.label.trim() || t('q_defaultLabel', { n: i + 1 })} findings={analyses[i].findings} />
      ))}

      <p className="text-sm text-slate-600">{t('q_independence')}</p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-100">
      <legend className="sr-only">{title}</legend>
      <h2 aria-hidden="true" className="mb-3 text-lg font-bold text-slate-900">
        {title}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </fieldset>
  )
}

function ContextCard({ context }: { context: QuoteContext }) {
  const { t } = useLanguage()
  const none = t('q_ctx_none')
  const phase = context.connectionPhase ? t(`calc_phase_${context.connectionPhase}` as TranslationKey) : none
  return (
    <section className="rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-100">
      <h2 className="font-bold text-slate-900">{t('q_context')}</h2>
      <dl className="mt-2 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-slate-600">{t('q_ctx_size')}</dt>
          <dd className="font-semibold">{context.suggestedKWp !== null ? t('calc_valueKWp', { value: fmt(context.suggestedKWp, 2) }) : none}</dd>
        </div>
        <div>
          <dt className="text-slate-600">{t('q_ctx_phase')}</dt>
          <dd className="font-semibold">{phase}</dd>
        </div>
        <div>
          <dt className="text-slate-600">{t('q_ctx_load')}</dt>
          <dd className="font-semibold">{context.sanctionedLoadKW !== null ? t('q_kwValue', { value: fmt(context.sanctionedLoadKW, 2) }) : none}</dd>
        </div>
      </dl>
      {(context.connectionPhase === null || context.sanctionedLoadKW === null) && (
        <p className="mt-2 text-sm text-slate-700">
          {t('q_ctx_hint')}{' '}
          <Link to="/calculator" className="font-semibold text-brand-700 underline">
            {t('q_goCalculator')}
          </Link>
        </p>
      )}
    </section>
  )
}

function Comparison({ quotes, analyses }: { quotes: Quote[]; analyses: QuoteAnalysis[] }) {
  const { t } = useLanguage()
  const dash = '—'
  const rs = (v: number | null) => (v === null ? dash : t('q_rs', { value: fmt(v) }))
  const perW = (v: number | null) => (v === null ? dash : t('q_perWatt', { value: fmt(v, 1) }))
  const rows: { key: TranslationKey; cell: (q: Quote, a: QuoteAnalysis) => string }[] = [
    { key: 'q_row_total', cell: (_q, a) => rs(a.summary.grandTotal) },
    { key: 'q_row_size', cell: (_q, a) => (a.summary.panelKWp === null ? dash : t('calc_valueKWp', { value: fmt(a.summary.panelKWp, 2) })) },
    { key: 'q_row_perWatt', cell: (_q, a) => perW(a.summary.pricePerWatt) },
    { key: 'q_row_perWattEx', cell: (q, a) => (q.hasBattery ? perW(a.summary.pricePerWattExBattery) : dash) },
    {
      key: 'q_row_panels',
      cell: (q) => (q.panelQty || q.panelWatt ? t('q_panelsValue', { qty: q.panelQty || '?', watt: q.panelWatt || '?', brand: q.panelBrand }) : dash),
    },
    { key: 'q_row_inverter', cell: (q) => (q.inverterKW || q.inverterBrand ? t('q_inverterValue', { kw: q.inverterKW || '?', brand: q.inverterBrand }) : dash) },
    { key: 'q_row_battery', cell: (q) => (q.hasBattery ? t('q_batteryValue', { kwh: q.batteryKWh || '?', brand: q.batteryBrand }) : t('q_noBattery')) },
    { key: 'q_row_important', cell: (_q, a) => String(a.findings.filter((f) => f.severity === 'important').length) },
    { key: 'q_row_questions', cell: (_q, a) => String(a.findings.filter((f) => f.severity === 'question').length) },
  ]
  return (
    <section aria-labelledby="compare-heading" className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-100">
      <h2 id="compare-heading" className="mb-3 text-lg font-bold text-slate-900">
        {t('q_compare')}
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[20rem] text-sm">
          <thead>
            <tr>
              <th scope="col" className="sr-only">
                {t('q_compare')}
              </th>
              {quotes.map((q, i) => (
                <th key={q.id} scope="col" className="px-2 py-1 text-start font-bold text-brand-800">
                  {q.label.trim() || t('q_defaultLabel', { n: i + 1 })}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="border-t border-slate-100 align-top">
                <th scope="row" className="py-2 pe-2 text-start font-semibold text-slate-600">
                  {t(row.key)}
                </th>
                {quotes.map((q, i) => (
                  <td key={q.id} className="px-2 py-2">
                    {row.cell(q, analyses[i])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">{t('q_perWattNote')}</p>
    </section>
  )
}

function Findings({ label, findings }: { label: string; findings: Finding[] }) {
  const { t } = useLanguage()
  const message = (f: Finding) => {
    const params: Record<string, string | number> = { ...f.params }
    if (typeof params.part === 'string') params.part = t(`qpart_${params.part}` as TranslationKey)
    for (const k of ['total', 'sum', 'diff', 'rate', 'expected', 'amount'] as const) {
      if (typeof params[k] === 'number') params[k] = fmt(params[k] as number)
    }
    return t(`qf_${f.code}` as TranslationKey, params)
  }
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-100">
      <h2 className="mb-3 text-lg font-bold text-slate-900">{t('q_findingsFor', { label })}</h2>
      {findings.length === 0 ? (
        <p className="text-sm text-slate-700">{t('q_noFindings')}</p>
      ) : (
        <ul className="space-y-2">
          {findings.map((f, i) => (
            <li key={`${f.code}-${i}`} className="flex gap-2 text-sm">
              <span
                className={
                  'h-fit shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ' +
                  (f.severity === 'important' ? 'bg-amber-100 text-amber-900' : 'bg-sky-100 text-sky-900')
                }
              >
                {t(f.severity === 'important' ? 'q_sev_important' : 'q_sev_question')}
              </span>
              <span className="text-slate-800">{message(f)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
