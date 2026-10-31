import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { NEPRA_PROSUMER_2026 } from '../data/regulations'
import { PESHAWAR_SOLAR } from '../data/solarResource'
import { useReferenceData } from '../data/referenceContext'
import type { ResidentialCategory } from '../data/tariffs'
import { runScenario, type ScenarioResult } from '../engine/finance'
import { QUOTES_STORAGE_KEY, restoreQuotes, summarizeQuote } from '../engine/quotes'
import type { TranslationKey } from '../i18n/translations'
import { useLanguage } from '../i18n/useLanguage'
import { evaluateForm, loadStoredForm, parseField } from '../lib/calculatorForm'
import {
  DEFAULT_FINANCE_FORM,
  exportRegimeFor,
  FINANCE_RANGES,
  FINANCE_STORAGE_KEY,
  parseFinanceForm,
  restoreFinanceForm,
  type FinanceField,
  type FinanceForm,
} from '../lib/financeForm'

const fmt = (n: number, d = 0) => new Intl.NumberFormat('en-US', { maximumFractionDigits: d }).format(n)
const monthKey = (i: number) => `month_${i}` as TranslationKey

function loadFinance(): FinanceForm {
  try {
    return restoreFinanceForm(window.localStorage.getItem(FINANCE_STORAGE_KEY))
  } catch {
    return DEFAULT_FINANCE_FORM
  }
}
function loadQuotes() {
  try {
    return restoreQuotes(window.localStorage.getItem(QUOTES_STORAGE_KEY))
  } catch {
    return []
  }
}

interface ScenarioRow {
  key: string
  label: string
  kWp: number
  batteryKWh: number
  cost: number | null
  /** Larger than the sanctioned load: net billing not allowed (reg 3(2)), so no export assumed. */
  overLoad: boolean
  exportsPaid: boolean
  result: ScenarioResult
}

export function FinancePage() {
  const { t } = useLanguage()
  const reference = useReferenceData()
  const TARIFF = reference.tariff
  const [form, setForm] = useState<FinanceForm>(loadFinance)
  const [selectedKey, setSelectedKey] = useState<string>('calc')
  useEffect(() => {
    try {
      window.localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify(form))
    } catch {
      // storage unavailable
    }
  }, [form])
  const update = (patch: Partial<FinanceForm>) => setForm((f) => ({ ...f, ...patch }))

  // Inputs from the calculator and quotations pages (same device).
  const house = useMemo(() => {
    const calc = loadStoredForm()
    const solar = PESHAWAR_SOLAR.status === 'ok' ? PESHAWAR_SOLAR.data : null
    const ev = evaluateForm(calc, solar, NEPRA_PROSUMER_2026)
    const load = parseField(calc.sanctionedLoadKW)
    const shading = parseField(calc.shadingPct)
    return {
      solar,
      consumption: ev.consumption.ok ? ev.consumption.value : null,
      sizing: ev.sizing,
      sanctionedLoadKW: load.kind === 'number' && load.value > 0 ? load.value : null,
      phase: calc.phase === 'unknown' ? null : calc.phase,
      shadingPct: shading.kind === 'number' ? shading.value : 0,
    }
  }, [])
  const quotes = useMemo(() => loadQuotes(), [])

  const billingBase = house.sanctionedLoadKW ? { sanctionedLoadKW: house.sanctionedLoadKW, phase: house.phase ?? ('single' as const) } : null
  const parsed = parseFinanceForm(form, billingBase, TARIFF, reference.exportRate.rate)
  const regime = exportRegimeFor(house.phase, NEPRA_PROSUMER_2026.eligiblePhases)
  const missing: TranslationKey[] = []
  if (!house.consumption) missing.push('fin_need_units')
  if (!house.sanctionedLoadKW) missing.push('fin_need_load')
  if (!house.solar) missing.push('fin_need_solar')
  const hasErrors = Object.keys(parsed.errors).length > 0

  // Cheap to compute (a few scenarios × 20 years × 12 months), so no caching is needed.
  const rows: ScenarioRow[] = (() => {
    if (missing.length > 0 || hasErrors || !house.consumption || !house.solar || !billingBase) return []
    const v = parsed.values
    const settings = {
      billing: { ...billingBase, category: form.category, peakShare: v.peakPct / 100 },
      calibrationFactor: parsed.calibration.status === 'ok' ? parsed.calibration.factor : 1,
      exportRatePerKWh: v.exportRate,
      balance: { daytimeShare: v.daytimePct / 100, batteryEfficiency: v.batteryEfficiencyPct / 100 },
      monthlyYield: house.solar.monthlyKWhPerKWp,
      extraShadingLossPct: house.shadingPct,
      years: v.years,
      degradationPct: v.degradationPct,
      priceIncreasePct: v.priceIncreasePct,
    }
    const out: ScenarioRow[] = []
    const maxForNetBilling = billingBase.sanctionedLoadKW * NEPRA_PROSUMER_2026.maxSystemVsSanctionedLoad
    const add = (key: string, label: string, kWp: number, batteryKWh: number, cost: number | null) => {
      const overLoad = regime === 'net_billing' && kWp > maxForNetBilling
      out.push({
        key,
        label,
        kWp,
        batteryKWh,
        cost,
        overLoad,
        exportsPaid: regime === 'net_billing' && !overLoad,
        result: runScenario(
          house.consumption!.monthlyKWh,
          { systemKWp: kWp, batteryUsableKWh: (batteryKWh * v.batteryUsablePct) / 100, costRs: cost, regime: overLoad ? 'no_export' : regime },
          settings,
          TARIFF,
        ),
      })
    }
    if (house.sizing && house.sizing.systemKWp > 0) add('calc', t('fin_sc_calc'), house.sizing.systemKWp, 0, parsed.suggestedSystemCost)
    quotes.forEach((q, i) => {
      const s = summarizeQuote(q)
      if (s.panelKWp && s.panelKWp > 0) add(q.id, q.label.trim() || t('q_defaultLabel', { n: i + 1 }), s.panelKWp, s.batteryKWh ?? 0, s.grandTotal)
    })
    return out
  })()

  const selected = rows.find((r) => r.key === selectedKey) ?? rows[0] ?? null

  const calibrationMessage = () => {
    const c = parsed.calibration
    const range = c.status === 'invalid' ? c.expectedRange : null
    return range
      ? t('fin_cal_invalid', { min: `Rs ${fmt(range[0])}`, max: `Rs ${fmt(range[1])}` })
      : t('fin_cal_incomplete')
  }

  const field = (
    key: FinanceField | 'calUnits' | 'calBill' | 'suggestedSystemCost',
    labelKey: TranslationKey,
    hintKey?: TranslationKey,
    placeholder?: string,
  ) => {
    const id = `fin-${key}`
    // The calibration error is shown once, under the amount field.
    const bad = key === 'calUnits' || key === 'calBill' ? parsed.errors.calibration === true : parsed.errors[key] === true
    const showMessage = bad && key !== 'calUnits'
    const range = key in FINANCE_RANGES ? FINANCE_RANGES[key as FinanceField] : null
    return (
      <div>
        <label htmlFor={id} className="block text-sm font-semibold text-slate-800">
          {t(labelKey)}
        </label>
        <input
          id={id}
          inputMode="decimal"
          dir="ltr"
          autoComplete="off"
          value={form[key]}
          placeholder={placeholder}
          onChange={(e) => update({ [key]: e.target.value } as Partial<FinanceForm>)}
          aria-invalid={bad}
          aria-describedby={hintKey || bad ? `${id}-hint` : undefined}
          className={'mt-1 block w-full rounded-lg border bg-white px-3 py-2 text-base ' + (bad ? 'border-red-600 ring-1 ring-red-600' : 'border-slate-300')}
        />
        {(hintKey || showMessage) && (
          <p id={`${id}-hint`} className={'mt-1 text-xs ' + (showMessage ? 'font-semibold text-red-700' : 'text-slate-600')}>
            {showMessage
              ? range
                ? t('calc_fieldError', { min: range.min, max: range.max })
                : key === 'suggestedSystemCost'
                  ? t('q_fieldBad')
                  : calibrationMessage()
              : hintKey
                ? t(hintKey, { rate: reference.exportRate.rate })
                : null}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">{t('fin_title')}</h1>
        <p className="mt-1 text-slate-700">{t('fin_intro')}</p>
      </header>

      <Notice tone={TARIFF.verification.status === 'verified' ? 'ok' : 'warn'}>
        {t(TARIFF.verification.status === 'verified' ? 'fin_tariffSource' : 'fin_tariffUnverified', {
          ref: TARIFF.source.reference,
          date: TARIFF.source.documentDate || TARIFF.effectiveFrom,
        })}{' '}
        <Link to="/rules" className="font-semibold underline">
          {t('fin_seeRules')}
        </Link>
      </Notice>

      {missing.length > 0 && (
        <Notice tone="warn">
          <span className="block font-semibold">{t('fin_need_heading')}</span>
          <ul className="mt-1 list-disc ps-5">
            {missing.map((k) => (
              <li key={k}>{t(k)}</li>
            ))}
          </ul>
          <Link to="/calculator" className="mt-2 inline-block font-semibold text-brand-700 underline">
            {t('q_goCalculator')}
          </Link>
        </Notice>
      )}

      <Card title={t('fin_sec_bill')}>
        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">{t('fin_category')}</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {(['unprotected', 'protected', 'lifeline'] as ResidentialCategory[]).map((c) => (
              <label key={c} className={'flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm ' + (form.category === c ? 'border-brand-600 bg-brand-50 font-semibold' : 'border-slate-300')}>
                <input type="radio" name="category" checked={form.category === c} onChange={() => update({ category: c })} />
                {t(`fin_cat_${c}` as TranslationKey)}
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-600">{t('fin_category_hint')}</p>
        </fieldset>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {field('calUnits', 'fin_calUnits')}
          {field('calBill', 'fin_calBill', 'fin_cal_hint')}
        </div>
        <p className="mt-2 text-sm text-slate-700">
          {parsed.calibration.status === 'ok'
            ? t('fin_cal_ok', { factor: fmt(parsed.calibration.factor, 2) })
            : parsed.calibration.status === 'invalid'
              ? t('fin_cal_notUsed')
              : t('fin_cal_none')}
        </p>
      </Card>

      <Card title={t('fin_sec_assumptions')}>
        <div className="grid gap-3 sm:grid-cols-2">
          {regime === 'net_billing' && field('exportRate', 'fin_exportRate', 'fin_exportRate_hint', String(reference.exportRate.rate))}
          {field('daytimePct', 'fin_daytime', 'fin_daytime_hint')}
          {house.sanctionedLoadKW !== null && house.sanctionedLoadKW >= TARIFF.touFromSanctionedKW && field('peakPct', 'fin_peak', 'fin_peak_hint')}
          {field('batteryUsablePct', 'fin_batteryUsable')}
          {field('batteryEfficiencyPct', 'fin_batteryEff')}
          {field('years', 'fin_years', 'fin_years_hint')}
          {field('degradationPct', 'fin_degradation')}
          {field('priceIncreasePct', 'fin_priceIncrease', 'fin_priceIncrease_hint')}
          {field('suggestedSystemCost', 'fin_suggestedCost', 'fin_suggestedCost_hint')}
        </div>
      </Card>

      {regime === 'net_billing' ? (
        reference.exportRate.verified ? (
          <Notice tone="ok">{t('fin_exportVerified', { rate: reference.exportRate.rate, source: reference.exportRate.source })}</Notice>
        ) : (
          <Notice tone="warn">{t('fin_exportUnverified', { source: reference.exportRate.source })}</Notice>
        )
      ) : (
        <Notice tone="warn">{t(house.phase === null ? 'fin_regime_unknown' : 'fin_regime_noExport')}</Notice>
      )}

      {hasErrors && missing.length === 0 && <Notice tone="error">{t('calc_fixErrors')}</Notice>}

      {rows.length > 0 && (
        <section aria-labelledby="fin-results" className="space-y-4">
          <h2 id="fin-results" className="text-xl font-bold text-slate-900">
            {t('calc_results')}
          </h2>
          {parsed.calibration.status !== 'ok' && <Notice tone="info">{t('fin_beforeTaxes')}</Notice>}

          <div className="overflow-x-auto rounded-2xl bg-white p-3 shadow-sm ring-1 ring-brand-100">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="text-slate-600">
                  <th scope="col" className="p-2 text-start">{t('fin_col_option')}</th>
                  <th scope="col" className="p-2 text-end">{t('fin_col_billNow')}</th>
                  <th scope="col" className="p-2 text-end">{t('fin_col_billSolar')}</th>
                  <th scope="col" className="p-2 text-end">{t('fin_col_saving')}</th>
                  <th scope="col" className="p-2 text-end">{t('fin_col_payback')}</th>
                  <th scope="col" className="p-2 text-end">{t('fin_col_net', { years: parsed.values.years })}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className={'border-t border-slate-100 ' + (selected?.key === r.key ? 'bg-brand-50' : '')}>
                    <th scope="row" className="p-2 text-start font-semibold">
                      <button type="button" className="text-start text-brand-800 underline" onClick={() => setSelectedKey(r.key)} aria-pressed={selected?.key === r.key}>
                        {r.label}
                      </button>
                      <span className="block text-xs font-normal text-slate-600">
                        {t('calc_valueKWp', { value: fmt(r.kWp, 2) })}
                        {r.batteryKWh > 0 ? ` + ${t('q_batteryValue', { kwh: fmt(r.batteryKWh, 2), brand: '' }).trim()}` : ''}
                      </span>
                      {r.overLoad && <span className="mt-1 block text-xs font-normal text-amber-800">{t('fin_overLoad')}</span>}
                    </th>
                    <td className="p-2 text-end" dir="ltr">{t('q_rs', { value: fmt(r.result.year1BillWithout) })}</td>
                    <td className="p-2 text-end" dir="ltr">{t('q_rs', { value: fmt(r.result.year1BillWith) })}</td>
                    <td className="p-2 text-end font-bold text-brand-800" dir="ltr">{t('q_rs', { value: fmt(r.result.year1Savings) })}</td>
                    <td className="p-2 text-end">
                      {r.cost === null ? t('fin_noCost') : r.result.paybackYears === null ? t('fin_noPayback', { years: parsed.values.years }) : t('fin_years_value', { value: fmt(r.result.paybackYears, 1) })}
                    </td>
                    <td className="p-2 text-end" dir="ltr">{r.result.netGain === null ? '—' : t('q_rs', { value: fmt(r.result.netGain) })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-600">{t('fin_tableNote')}</p>

          {selected && <MonthlyDetail row={selected} />}

          <Card title={t('fin_notIncluded_title')}>
            <ul className="list-disc space-y-1 ps-5 text-sm text-slate-700">
              <li>{t('fin_notIncluded_1')}</li>
              <li>{t('fin_notIncluded_2')}</li>
              <li>{t('fin_notIncluded_3')}</li>
              <li>{t('fin_notIncluded_4')}</li>
            </ul>
          </Card>
        </section>
      )}
      <p className="text-sm text-slate-600">{t('calc_disclaimer')}</p>
    </div>
  )
}

function MonthlyDetail({ row }: { row: ScenarioRow }) {
  const { t } = useLanguage()
  const r = row.result
  const worst = r.months.reduce((best, m, i) => (m.billWith > r.months[best].billWith ? i : best), 0)
  const exceeded = r.months.some((m) => m.exceededCategory)
  return (
    <Card title={t('fin_monthly_title', { label: row.label })}>
      <dl className="mb-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        <Stat label={t('fin_import')} value={t('calc_valueKWh', { value: fmt(r.year1ImportKWh) })} />
        {row.exportsPaid ? (
          <Stat label={t('fin_export')} value={t('calc_valueKWh', { value: fmt(r.year1ExportKWh) })} />
        ) : (
          <Stat label={t('fin_wasted')} value={t('calc_valueKWh', { value: fmt(r.year1WastedKWh) })} />
        )}
        <Stat label={t('fin_worstMonth')} value={t(monthKey(worst))} />
      </dl>
      <p className="mb-3 text-sm text-slate-700">{t('fin_worstMonth_note', { month: t(monthKey(worst)), bill: fmt(r.months[worst].billWith) })}</p>
      {exceeded && <Notice tone="warn">{t('fin_exceeded')}</Notice>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr className="text-slate-600">
              <th scope="col" className="p-1 text-start">{t('calc_month')}</th>
              <th scope="col" className="p-1 text-end">{t('calc_chartUse')}</th>
              <th scope="col" className="p-1 text-end">{t('calc_chartGen')}</th>
              <th scope="col" className="p-1 text-end">{t('fin_import')}</th>
              <th scope="col" className="p-1 text-end">{t(row.exportsPaid ? 'fin_export' : 'fin_wasted')}</th>
              <th scope="col" className="p-1 text-end">{t('fin_col_monthNow')}</th>
              <th scope="col" className="p-1 text-end">{t('fin_col_monthSolar')}</th>
            </tr>
          </thead>
          <tbody>
            {r.months.map((m, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="p-1">{t(monthKey(i))}</td>
                <td className="p-1 text-end" dir="ltr">{fmt(m.load)}</td>
                <td className="p-1 text-end" dir="ltr">{fmt(m.generation)}</td>
                <td className="p-1 text-end" dir="ltr">{fmt(m.import)}</td>
                <td className="p-1 text-end" dir="ltr">{fmt(m.export)}</td>
                <td className="p-1 text-end" dir="ltr">{fmt(m.billWithout)}</td>
                <td className="p-1 text-end font-semibold" dir="ltr">{fmt(m.billWith)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-600">{t('fin_negativeNote')}</p>
    </Card>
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

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-brand-50 p-2">
      <dt className="text-xs text-slate-600">{label}</dt>
      <dd className="font-bold text-brand-900">{value}</dd>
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
  return <div className={`rounded-xl border p-3 text-sm ${TONES[tone]}`}>{children}</div>
}
