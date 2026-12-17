import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { BillReader } from '../components/BillReader'
import { NEPRA_PROSUMER_2026 } from '../data/regulations'
import { CITIES, DISCOS, findCity, solarStatusFor } from '../data/cities'
import { MONTHS_IN_YEAR } from '../engine/consumption'
import type { TranslationKey } from '../i18n/translations'
import { useLanguage } from '../i18n/useLanguage'
import {
  DEFAULT_FORM,
  evaluateForm,
  FIELD_RANGES,
  loadStoredForm,
  storeForm,
  type CalculatorForm,
  type NumericField,
} from '../lib/calculatorForm'

const MonthlyChart = lazy(() => import('../components/MonthlyChart'))

// FICTIONAL example (a household that uses more in summer). Labelled as fictional in the UI.
const DEMO_MONTHS = ['180', '170', '220', '320', '480', '620', '700', '680', '520', '330', '200', '190']

const fmt = (n: number, decimals = 0) => new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n)
const monthKey = (i: number) => `month_${i}` as TranslationKey
const monthShortKey = (i: number) => `monthShort_${i}` as TranslationKey

const inputClass = (error: boolean) =>
  'mt-1 block w-full rounded-lg border bg-white px-3 py-2 text-base text-slate-900 ' +
  (error ? 'border-red-600 ring-1 ring-red-600' : 'border-slate-300 focus:border-brand-600')

export function CalculatorPage() {
  const { t, language } = useLanguage()
  const [form, setForm] = useState<CalculatorForm>(loadStoredForm)
  const [demoUsed, setDemoUsed] = useState(false)

  useEffect(() => storeForm(form), [form])

  const solarStatus = solarStatusFor(form.cityId)
  const solar = solarStatus.status === 'ok' ? solarStatus.data : null
  const city = findCity(form.cityId)
  const result = useMemo(() => evaluateForm(form, solar, NEPRA_PROSUMER_2026), [form, solar])

  const update = (patch: Partial<CalculatorForm>) => setForm((f) => ({ ...f, ...patch }))
  const setMonth = (i: number, value: string) =>
    setForm((f) => ({ ...f, months: f.months.map((m, j) => (j === i ? value : m)) }))

  const numberField = (key: NumericField, labelKey: TranslationKey, hintKey: TranslationKey) => {
    const id = `f-${key}`
    const error = result.fieldErrors[key] === true
    const range = FIELD_RANGES[key]
    return (
      <div>
        <label htmlFor={id} className="block font-semibold text-slate-800">
          {t(labelKey)}
        </label>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          dir="ltr"
          value={form[key]}
          onChange={(e) => update({ [key]: e.target.value })}
          aria-invalid={error}
          aria-describedby={`${id}-hint${error ? ` ${id}-err` : ''}`}
          className={inputClass(error)}
        />
        <p id={`${id}-hint`} className="mt-1 text-sm text-slate-600">
          {t(hintKey)}
        </p>
        {error && (
          <p id={`${id}-err`} className="mt-1 text-sm font-semibold text-red-700">
            {t('calc_fieldError', { min: range.min, max: range.max })}
          </p>
        )}
      </div>
    )
  }

  const c = result.consumption
  const s = result.sizing
  const hasFieldErrors = Object.keys(result.fieldErrors).length > 0 || result.monthErrors.some(Boolean)

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">{t('calc_title')}</h1>
        <p className="mt-1 text-slate-700">{t('calc_intro')}</p>
      </header>

      {/* Step 1 */}
      <Card title={t('calc_step1')}>
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="f-city" className="block font-semibold text-slate-800">{t('calc_city')}</label>
            <select
              id="f-city"
              value={form.cityId}
              onChange={(e) => update({ cityId: e.target.value })}
              aria-describedby="f-city-hint"
              className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-brand-600"
            >
              {[...CITIES]
                .sort((a, b) => a[language].localeCompare(b[language], language))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c[language]}
                  </option>
                ))}
            </select>
            <p id="f-city-hint" className="mt-1 text-sm text-slate-600">
              {t('calc_disco', { disco: DISCOS[city.disco][language] })}. {t('calc_city_hint')}
            </p>
          </div>
          <fieldset>
            <legend className="font-semibold text-slate-800">{t('calc_phase')}</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {(['single', 'three', 'unknown'] as const).map((p) => (
                <label
                  key={p}
                  className={
                    'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 ' +
                    (form.phase === p ? 'border-brand-600 bg-brand-50 font-semibold' : 'border-slate-300 bg-white')
                  }
                >
                  <input type="radio" name="phase" value={p} checked={form.phase === p} onChange={() => update({ phase: p })} />
                  {t(`calc_phase_${p}` as TranslationKey)}
                </label>
              ))}
            </div>
            <p className="mt-1 text-sm text-slate-600">{t('calc_phase_hint')}</p>
          </fieldset>
          {numberField('sanctionedLoadKW', 'calc_load', 'calc_load_hint')}
        </div>
      </Card>

      {/* Step 2 */}
      <Card title={t('calc_step2')}>
        <BillReader
          onApply={(r) => {
            update({
              months: r.months.map((m) => (m === null ? '' : String(m))),
              ...(r.sanctionedLoadKW !== null ? { sanctionedLoadKW: String(r.sanctionedLoadKW) } : {}),
              ...(r.phase ? { phase: r.phase } : {}),
            })
            setDemoUsed(false)
          }}
        />
        <p className="mb-3 text-sm text-slate-600">{t('calc_months_hint')}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {Array.from({ length: MONTHS_IN_YEAR }, (_, i) => {
            const id = `m-${i}`
            const error = result.monthErrors[i]
            return (
              <div key={id}>
                <label htmlFor={id} className="block text-sm font-semibold text-slate-800">
                  {t(monthKey(i))}
                </label>
                <input
                  id={id}
                  inputMode="numeric"
                  autoComplete="off"
                  dir="ltr"
                  placeholder="kWh"
                  value={form.months[i]}
                  onChange={(e) => setMonth(i, e.target.value)}
                  aria-invalid={error}
                  aria-describedby={error ? `${id}-err` : undefined}
                  className={inputClass(error)}
                />
                {error && (
                  <p id={`${id}-err`} className="mt-1 text-xs font-semibold text-red-700">
                    {t('calc_monthError')}
                  </p>
                )}
              </div>
            )
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              update({ months: DEMO_MONTHS })
              setDemoUsed(true)
            }}
            className="min-h-11 rounded-lg border border-brand-600 px-4 font-semibold text-brand-700 hover:bg-brand-50"
          >
            {t('calc_demo')}
          </button>
          <button
            type="button"
            onClick={() => {
              update({ months: DEFAULT_FORM.months })
              setDemoUsed(false)
            }}
            className="min-h-11 rounded-lg border border-slate-300 px-4 font-semibold text-slate-700 hover:bg-slate-50"
          >
            {t('calc_clear')}
          </button>
        </div>
        {demoUsed && (
          <p role="status" className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">
            {t('calc_demo_note')}
          </p>
        )}
      </Card>

      {/* Step 3 */}
      <Card title={t('calc_step3')}>
        <div className="grid gap-4 md:grid-cols-2">
          {numberField('roofAreaSqFt', 'calc_roof', 'calc_roof_hint')}
          {numberField('shadingPct', 'calc_shading', 'calc_shading_hint')}
          {numberField('targetPct', 'calc_target', 'calc_target_hint')}
          {numberField('panelWatt', 'calc_panel', 'calc_panel_hint')}
          {numberField('sqFtPerKWp', 'calc_area', 'calc_area_hint')}
        </div>
        <p className="mt-3 text-xs text-slate-500">{t('calc_saved')}</p>
      </Card>

      {/* Results */}
      <section aria-labelledby="results-heading" aria-live="polite" className="space-y-4">
        <h2 id="results-heading" className="text-xl font-bold text-slate-900">
          {t('calc_results')}
        </h2>

        {solarStatus.status !== 'ok' && (
          <Notice tone="warn">{t(solarStatus.status === 'invalid' ? 'calc_solarInvalid' : 'calc_solarMissing')}</Notice>
        )}

        {hasFieldErrors ? (
          <Notice tone="error">{t('calc_fixErrors')}</Notice>
        ) : !c.ok ? (
          c.error.code === 'too_few_months' && (
            <Notice tone="info">{t('calc_needMonths', { required: c.error.required, known: c.error.known })}</Notice>
          )
        ) : (
          <>
            <Card title={t('calc_useHeading')}>
              <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label={t('calc_annual')} value={t('calc_valueKWh', { value: fmt(c.value.annualKWh) })} />
                <Stat label={t('calc_avgMonthly')} value={t('calc_valueKWh', { value: fmt(c.value.averageMonthlyKWh) })} />
                <Stat label={t('calc_peak')} value={t(monthKey(c.value.peakMonthIndex))} />
                <Stat label={t('calc_summerShare')} value={t('calc_valuePct', { value: fmt(c.value.summerShare * 100) })} />
              </dl>
              {c.value.knownMonths < MONTHS_IN_YEAR && (
                <p className="mt-3 text-sm text-amber-800">
                  {t('calc_estimatedNote', { count: MONTHS_IN_YEAR - c.value.knownMonths })}
                </p>
              )}
            </Card>

            {s && (
              <>
                <Card title={t('calc_sizeHeading')}>
                  <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Stat
                      big
                      label={t('calc_systemSize')}
                      value={t('calc_valueKWp', { value: fmt(s.systemKWp, 2) })}
                      sub={t('calc_panels', { count: s.panelCount, watt: form.panelWatt.replace(/,/g, '').trim() })}
                    />
                    <Stat
                      big
                      label={t('calc_genYear')}
                      value={t('calc_valueKWh', { value: fmt(s.annualGenerationKWh) })}
                      sub={t('calc_coverage', { pct: fmt(s.coveragePct) })}
                    />
                    <Stat big label={t('calc_roofNeededLabel')} value={t('calc_valueSqFt', { value: fmt(s.roofNeededSqFt) })} />
                  </dl>
                  <p className="mt-3 text-sm text-slate-700">
                    {s.panelCount === 0 ? t('calc_zeroPanels') : t(`calc_limit_${s.limitedBy}` as TranslationKey)}
                  </p>
                  {s.limitedBy !== 'consumption' && (
                    <p className="mt-1 text-sm text-slate-700">{t('calc_ideal', { kwp: fmt(s.idealKWp, 2) })}</p>
                  )}
                </Card>

                <Card title={t('calc_chartHeading')}>
                  <Suspense fallback={<div className="h-64" />}>
                    <MonthlyChart
                      labels={Array.from({ length: MONTHS_IN_YEAR }, (_, i) => t(monthShortKey(i)))}
                      use={c.value.monthlyKWh}
                      generation={s.monthlyGenerationKWh}
                      useLabel={t('calc_chartUse')}
                      generationLabel={t('calc_chartGen')}
                    />
                  </Suspense>
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-semibold text-brand-700">{t('calc_chartTable')}</summary>
                    <table className="mt-2 w-full text-sm">
                      <thead>
                        <tr className="text-start text-slate-600">
                          <th className="py-1 text-start">{t('calc_month')}</th>
                          <th className="py-1 text-end">{t('calc_chartUse')}</th>
                          <th className="py-1 text-end">{t('calc_chartGen')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {c.value.monthlyKWh.map((u, i) => (
                          <tr key={i} className="border-t border-slate-100">
                            <td className="py-1">{t(monthKey(i))}</td>
                            <td className="py-1 text-end" dir="ltr">
                              {fmt(u)}
                              {c.value.estimated[i] ? '*' : ''}
                            </td>
                            <td className="py-1 text-end" dir="ltr">
                              {fmt(s.monthlyGenerationKWh[i])}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </details>
                </Card>

                <Card title={t('calc_netHeading')}>
                  {s.netBilling.eligible ? (
                    <Notice tone="ok">{t('calc_net_eligible')}</Notice>
                  ) : (
                    <ul className="space-y-2">
                      {s.netBilling.issues.map((issue) => (
                        <li key={issue}>
                          <Notice tone={issue === 'single_phase' ? 'warn' : 'info'}>{t(`calc_net_${issue}` as TranslationKey)}</Notice>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-3 text-sm text-slate-700">{t('calc_netRules')}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {t('calc_rulesSource', {
                      title: NEPRA_PROSUMER_2026.source.title,
                      ref: NEPRA_PROSUMER_2026.source.reference,
                      date: NEPRA_PROSUMER_2026.source.documentDate,
                    })}
                  </p>
                </Card>

                <Notice tone="info">{t('calc_savingsLater')}</Notice>
              </>
            )}
          </>
        )}

        {solar && (
          <p className="text-xs text-slate-500">
            {t('calc_solarSource', {
              source: solar.dataSource,
              db: solar.radiationDatabase ?? '—',
              date: solar.fetchedAt.slice(0, 10),
              tilt: solar.tiltDeg ?? '—',
              loss: solar.systemLossPct,
            })}
          </p>
        )}
        <p className="text-sm text-slate-600">{t('calc_disclaimer')}</p>
      </section>
    </div>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-100 md:p-5">
      <h2 className="mb-3 text-lg font-bold text-slate-900">{title}</h2>
      {children}
    </section>
  )
}

function Stat({ label, value, sub, big }: { label: string; value: string; sub?: string; big?: boolean }) {
  return (
    <div className="rounded-xl bg-brand-50 p-3">
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className={(big ? 'text-2xl' : 'text-lg') + ' font-bold text-brand-900'}>{value}</dd>
      {sub && <dd className="text-sm text-slate-700">{sub}</dd>}
    </div>
  )
}

const TONES = {
  info: 'border-sky-200 bg-sky-50 text-sky-900',
  ok: 'border-brand-200 bg-brand-50 text-brand-900',
  warn: 'border-amber-300 bg-amber-50 text-amber-900',
  error: 'border-red-300 bg-red-50 text-red-900',
} as const

function Notice({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return <p className={`rounded-xl border p-3 text-sm ${TONES[tone]}`}>{children}</p>
}
