import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { DISCOS, findCity } from '../data/cities'
import { useReferenceData } from '../data/referenceContext'
import { NEPRA_PROSUMER_2026 } from '../data/regulations'
import { MONTHS_IN_YEAR } from '../engine/consumption'
import { analyzeQuote } from '../engine/quotes'
import type { TranslationKey } from '../i18n/translations'
import { useLanguage } from '../i18n/useLanguage'
import { findingText } from '../lib/findingText'
import { todayIso } from '../lib/referenceData'
import { formatLatLng, googleMapsUrl, isolateLtr, loadSite } from '../lib/siteDetails'
import { listSitePhotos, photoTimeLabel, type SitePhoto } from '../lib/sitePhotos'
import { buildSavings, loadHouse, loadStoredFinanceForm, loadStoredQuotes } from '../lib/savingsModel'

const fmt = (n: number, d = 0) => new Intl.NumberFormat('en-US', { maximumFractionDigits: d }).format(n)
const monthKey = (i: number) => `month_${i}` as TranslationKey
const shortMonthKey = (i: number) => `monthShort_${i}` as TranslationKey

/*
  Printable summary (Module G). Built from the same calculations as the other
  pages. "Save as PDF" uses the browser's own print, which shapes Urdu text
  correctly (decision D8). Nothing is sent anywhere.
*/
export function ReportPage() {
  const { t, language } = useLanguage()
  const reference = useReferenceData()
  const house = useMemo(() => loadHouse(), [])
  const quotes = useMemo(() => loadStoredQuotes(), [])
  const financeForm = useMemo(() => loadStoredFinanceForm(), [])
  const today = todayIso()
  const site = useMemo(() => loadSite(), [])
  const [photos, setPhotos] = useState<SitePhoto[]>([])
  useEffect(() => {
    let alive = true
    listSitePhotos().then((p) => alive && setPhotos(p))
    return () => {
      alive = false
    }
  }, [])
  const showSite = site.customerName.trim() !== '' || site.location !== null || photos.length > 0

  const savings = buildSavings({
    house,
    quotes,
    form: financeForm,
    tariff: reference.tariff,
    exportRate: reference.exportRate.rate,
    labels: { calc: t('fin_sc_calc'), quote: (n) => t('q_defaultLabel', { n }) },
  })
  const quoteContext = {
    today,
    rule: NEPRA_PROSUMER_2026,
    connectionPhase: house.phase,
    sanctionedLoadKW: house.sanctionedLoadKW,
    suggestedKWp: house.sizing && house.sizing.systemKWp > 0 ? house.sizing.systemKWp : null,
  }
  const analyses = quotes.map((q) => analyzeQuote(q, quoteContext))
  const c = house.consumption
  const s = house.sizing
  const calcRow = savings.rows.find((r) => r.key === 'calc')
  const v = savings.parsed.values

  if (!c) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">{t('rep_title')}</h1>
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900">{t('rep_empty')}</p>
        <Link to="/calculator" className="font-semibold text-brand-700 underline">
          {t('q_goCalculator')}
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-5 print:space-y-3 print:text-[11pt]">
      {/* Screen-only toolbar */}
      <div className="rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-100 print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-12 rounded-xl bg-brand-700 px-5 font-bold text-white hover:bg-brand-800"
        >
          {t('rep_print')}
        </button>
        <p className="mt-2 text-sm text-slate-700">{t('rep_print_hint')}</p>
      </div>

      {/* Report heading */}
      <header className="flex items-center justify-between gap-3 border-b-2 border-brand-700 pb-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-900">{t('rep_title')}</h1>
          <p className="text-sm text-slate-700">
            {findCity(house.calcForm.cityId)[language]} ({language === 'ur' ? DISCOS[findCity(house.calcForm.cityId).disco].ur : findCity(house.calcForm.cityId).disco === 'KE' ? 'K-Electric' : findCity(house.calcForm.cityId).disco}) · {t('rep_date', { date: today })}
          </p>
        </div>
        <img src="/logo.svg" alt="" width={48} height={48} className="rounded-lg" />
      </header>

      {/* Site and customer (only when entered on the Site page) */}
      {showSite ? (
        <section aria-label={t('rep_site')} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-100 print:rounded-none print:p-0 print:shadow-none print:ring-0">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
            {site.customerName.trim() && (
              <div>
                <dt className="text-xs text-slate-600">{t('rep_customer')}</dt>
                <dd className="font-semibold">{site.customerName}</dd>
              </div>
            )}
            {site.customerId.trim() && (
              <div>
                <dt className="text-xs text-slate-600">{t('rep_customerId')}</dt>
                <dd className="font-semibold" dir="ltr">{site.customerId}</dd>
              </div>
            )}
            {site.location && (
              <div>
                <dt className="text-xs text-slate-600">{t('rep_location')}</dt>
                <dd className="font-semibold">
                  <a href={googleMapsUrl(site.location.lat, site.location.lng)} target="_blank" rel="noopener noreferrer" className="text-brand-800 underline" dir="ltr">
                    {formatLatLng(site.location.lat, site.location.lng)}
                  </a>
                </dd>
              </div>
            )}
          </dl>
        </section>
      ) : (
        <p className="text-sm print:hidden">
          <Link to="/site" className="font-semibold text-brand-700 underline">{t('card_site_desc')}</Link>
        </p>
      )}

      {/* 1. Use */}
      <Block n={1} title={t('calc_useHeading')}>
        <Facts
          items={[
            [t('calc_annual'), t('calc_valueKWh', { value: fmt(c.annualKWh) })],
            [t('calc_avgMonthly'), t('calc_valueKWh', { value: fmt(c.averageMonthlyKWh) })],
            [t('calc_peak'), t(monthKey(c.peakMonthIndex))],
            [t('calc_summerShare'), t('calc_valuePct', { value: fmt(c.summerShare * 100) })],
            [t('calc_phase'), house.phase ? t(`calc_phase_${house.phase}` as TranslationKey) : t('q_ctx_none')],
            [t('q_ctx_load'), house.sanctionedLoadKW ? t('q_kwValue', { value: fmt(house.sanctionedLoadKW, 2) }) : t('q_ctx_none')],
          ]}
        />
        <MonthTable
          rows={[
            [t('calc_chartUse'), c.monthlyKWh],
            ...(s ? ([[t('calc_chartGen'), s.monthlyGenerationKWh]] as [string, number[]][]) : []),
          ]}
          estimated={c.estimated}
        />
        {c.knownMonths < MONTHS_IN_YEAR && <p className="mt-1 text-xs text-slate-600">* {t('calc_estimatedNote', { count: MONTHS_IN_YEAR - c.knownMonths })}</p>}
      </Block>

      {/* 2. Suggested system */}
      {s && (
        <Block n={2} title={t('calc_sizeHeading')}>
          <Facts
            items={[
              [t('calc_systemSize'), `${t('calc_valueKWp', { value: fmt(s.systemKWp, 2) })} — ${t('calc_panels', { count: s.panelCount, watt: house.calcForm.panelWatt.replace(/,/g, '').trim() })}`],
              [t('calc_genYear'), `${t('calc_valueKWh', { value: fmt(s.annualGenerationKWh) })} (${t('calc_coverage', { pct: fmt(s.coveragePct) })})`],
              [t('calc_roofNeededLabel'), t('calc_valueSqFt', { value: fmt(s.roofNeededSqFt) })],
            ]}
          />
          <p className="mt-2 text-sm">{s.panelCount === 0 ? t('calc_zeroPanels') : t(`calc_limit_${s.limitedBy}` as TranslationKey)}</p>
          <p className="mt-1 text-sm font-semibold">{t('calc_netHeading')}:</p>
          <ul className="list-disc ps-5 text-sm">
            {s.netBilling.eligible ? <li>{t('calc_net_eligible')}</li> : s.netBilling.issues.map((i) => <li key={i}>{t(`calc_net_${i}` as TranslationKey)}</li>)}
          </ul>
        </Block>
      )}

      {/* 3. Quotations */}
      {quotes.length > 0 && (
        <Block n={3} title={t('q_title')}>
          <div className="overflow-x-auto print:overflow-visible" tabIndex={0}>
          <table className="w-full min-w-[28rem] text-sm print:min-w-0">
            <thead>
              <tr className="border-b border-slate-300 text-slate-600">
                <th scope="col" className="p-1 text-start" />
                {quotes.map((q, i) => (
                  <th key={q.id} scope="col" className="p-1 text-start font-bold text-brand-900">
                    {q.label.trim() || t('q_defaultLabel', { n: i + 1 })}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['q_row_total', (i: number) => (analyses[i].summary.grandTotal === null ? '—' : t('q_rs', { value: fmt(analyses[i].summary.grandTotal!) }))],
                  ['q_row_size', (i: number) => (analyses[i].summary.panelKWp === null ? '—' : t('calc_valueKWp', { value: fmt(analyses[i].summary.panelKWp!, 2) }))],
                  ['q_row_perWatt', (i: number) => (analyses[i].summary.pricePerWatt === null ? '—' : t('q_perWatt', { value: fmt(analyses[i].summary.pricePerWatt!, 1) }))],
                  ['q_row_inverter', (i: number) => (quotes[i].inverterKW || quotes[i].inverterBrand ? t('q_inverterValue', { kw: quotes[i].inverterKW || '?', brand: quotes[i].inverterBrand }) : '—')],
                  ['q_row_battery', (i: number) => (quotes[i].hasBattery ? t('q_batteryValue', { kwh: quotes[i].batteryKWh || '?', brand: quotes[i].batteryBrand }) : t('q_noBattery'))],
                  ['q_row_important', (i: number) => String(analyses[i].findings.filter((f) => f.severity === 'important').length)],
                  ['q_row_questions', (i: number) => String(analyses[i].findings.filter((f) => f.severity === 'question').length)],
                ] as [TranslationKey, (i: number) => string][]
              ).map(([key, cell]) => (
                <tr key={key} className="border-b border-slate-100">
                  <th scope="row" className="p-1 text-start font-semibold text-slate-600">
                    {t(key)}
                  </th>
                  {quotes.map((q, i) => (
                    <td key={q.id} className="p-1">
                      {cell(i)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          {quotes.map((q, i) =>
            analyses[i].findings.length === 0 ? null : (
              <div key={q.id} className="mt-3 break-inside-avoid">
                <p className="font-semibold">{t('q_findingsFor', { label: q.label.trim() || t('q_defaultLabel', { n: i + 1 }) })}</p>
                <ol className="list-decimal ps-8 text-sm">
                  {analyses[i].findings.map((f, j) => (
                    <li key={`${f.code}-${j}`}>
                      {f.severity === 'important' && <strong>{t('q_sev_important')}: </strong>}
                      {findingText(f, t)}
                    </li>
                  ))}
                </ol>
              </div>
            ),
          )}
        </Block>
      )}

      {/* 4. Savings */}
      <Block n={4} title={t('fin_title')}>
        {savings.rows.length === 0 ? (
          <p className="text-sm text-slate-700">{t('rep_noSavings')}</p>
        ) : (
          <>
            <div className="overflow-x-auto print:overflow-visible" tabIndex={0}>
            <table className="w-full min-w-[30rem] text-sm print:min-w-0">
              <thead>
                <tr className="border-b border-slate-300 text-slate-600">
                  <th scope="col" className="p-1 text-start">{t('fin_col_option')}</th>
                  <th scope="col" className="p-1 text-end">{t('fin_col_billNow')}</th>
                  <th scope="col" className="p-1 text-end">{t('fin_col_billSolar')}</th>
                  <th scope="col" className="p-1 text-end">{t('fin_col_saving')}</th>
                  <th scope="col" className="p-1 text-end">{t('fin_col_payback')}</th>
                </tr>
              </thead>
              <tbody>
                {savings.rows.map((r) => (
                  <tr key={r.key} className="border-b border-slate-100 align-top">
                    <th scope="row" className="p-1 text-start font-semibold">
                      {r.label}
                      <span className="block text-xs font-normal text-slate-600">
                        {t('calc_valueKWp', { value: fmt(r.kWp, 2) })}
                        {r.overLoad ? ` — ${t('fin_overLoad')}` : ''}
                      </span>
                    </th>
                    <td className="whitespace-nowrap p-1 text-end" dir="ltr">{t('q_rs', { value: fmt(r.result.year1BillWithout) })}</td>
                    <td className="whitespace-nowrap p-1 text-end" dir="ltr">{t('q_rs', { value: fmt(r.result.year1BillWith) })}</td>
                    <td className="whitespace-nowrap p-1 text-end font-bold" dir="ltr">{t('q_rs', { value: fmt(r.result.year1Savings) })}</td>
                    <td className="whitespace-nowrap p-1 text-end">
                      {r.cost === null ? t('fin_noCost') : r.result.paybackYears === null ? t('fin_noPayback', { years: v.years }) : t('fin_years_value', { value: fmt(r.result.paybackYears, 1) })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <ul className="mt-2 list-disc ps-5 text-xs text-slate-700">
              <li>
                {savings.parsed.calibration.status === 'ok'
                  ? t('fin_cal_ok', { factor: fmt(savings.parsed.calibration.factor, 2) })
                  : t('fin_cal_none')}
              </li>
              <li>{savings.regime === 'net_billing' ? t('rep_regime_net', { rate: fmt(v.exportRate, 2) }) : t(house.phase === null ? 'fin_regime_unknown' : 'fin_regime_noExport')}</li>
              {calcRow && <li>{t('fin_worstMonth_note', { month: t(monthKey(worstMonth(calcRow.result.months))), bill: fmt(calcRow.result.months[worstMonth(calcRow.result.months)].billWith) })}</li>}
            </ul>
          </>
        )}
      </Block>

      {/* 5. Site photos (stamped with time and location) */}
      {photos.length > 0 && (
        <Block n={5} title={t('rep_photos')}>
          <ul className="grid grid-cols-2 gap-3 print:gap-2">
            {photos.map((p) => (
              <ReportPhoto key={p.id} photo={p} />
            ))}
          </ul>
        </Block>
      )}

      {/* 6. Sources and assumptions */}
      <Block n={photos.length > 0 ? 6 : 5} title={t('rep_sources')}>
        <ul className="list-disc space-y-1 ps-5 text-xs text-slate-800">
          <li>
            {t('rep_src_tariff', {
              ref: reference.tariff.source.reference,
              date: reference.tariff.source.documentDate || reference.tariff.effectiveFrom,
              status: t(reference.tariff.verification.status === 'verified' ? 'rep_verified' : 'rep_unverified'),
            })}
          </li>
          <li>
            {t('rep_src_export', {
              rate: fmt(reference.exportRate.rate, 2),
              status: t(reference.exportRate.verified ? 'rep_verified' : 'rep_unverified'),
              source: reference.exportRate.source,
            })}
          </li>
          <li>{t('rep_src_nepra', { ref: NEPRA_PROSUMER_2026.source.reference, date: NEPRA_PROSUMER_2026.source.documentDate })}</li>
          {house.solar && <li>{t('rep_src_solar', { source: house.solar.dataSource, db: house.solar.radiationDatabase ?? '—', date: house.solar.fetchedAt.slice(0, 10) })}</li>}
          <li>
            {t('rep_assumptions', {
              panel: house.calcForm.panelWatt,
              area: house.calcForm.sqFtPerKWp,
              day: fmt(v.daytimePct),
              years: v.years,
              degr: fmt(v.degradationPct, 2),
              price: fmt(v.priceIncreasePct, 2),
            })}
          </li>
        </ul>
        <p className="mt-3 text-xs font-semibold text-slate-800">{t('calc_disclaimer')}</p>
        <p className="text-xs text-slate-700">{t('independence')}</p>
        <p className="mt-1 text-xs text-slate-500">
          {t('rep_footer', { lang: language === 'ur' ? 'اردو' : 'English' })}
        </p>
      </Block>
    </div>
  )
}

function ReportPhoto({ photo }: { photo: SitePhoto }) {
  const { t } = useLanguage()
  const url = useMemo(() => URL.createObjectURL(photo.blob), [photo.blob])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  const time = isolateLtr(photoTimeLabel(photo))
  return (
    <li className="break-inside-avoid">
      <img src={url} alt={t(photo.timeSource === 'camera' ? 'site_time_camera' : 'site_time_file', { time })} className="block w-full rounded-lg print:rounded-none" />
      <p className="mt-1 text-xs text-slate-700">{t(photo.timeSource === 'camera' ? 'site_time_camera' : 'site_time_file', { time })}</p>
    </li>
  )
}

function worstMonth(months: { billWith: number }[]): number {
  return months.reduce((best, m, i) => (m.billWith > months[best].billWith ? i : best), 0)
}

function Block({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-100 print:rounded-none print:p-0 print:shadow-none print:ring-0">
      <h2 className="mb-2 break-after-avoid text-lg font-bold text-brand-900 print:text-[13pt]">
        <bdi>{n}.</bdi> {title}
      </h2>
      {children}
    </section>
  )
}

function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
      {items.map(([k, val]) => (
        <div key={k}>
          <dt className="text-xs text-slate-600">{k}</dt>
          <dd className="font-semibold">{val}</dd>
        </div>
      ))}
    </dl>
  )
}

function MonthTable({ rows, estimated }: { rows: [string, number[]][]; estimated: boolean[] }) {
  const { t } = useLanguage()
  return (
    <div className="mt-3 overflow-x-auto print:overflow-visible" tabIndex={0}>
      <table className="w-full min-w-[34rem] text-xs print:min-w-0">
        <thead>
          <tr className="border-b border-slate-300 text-slate-600">
            <th scope="col" className="p-1 text-start" />
            {Array.from({ length: MONTHS_IN_YEAR }, (_, i) => (
              <th key={i} scope="col" className="p-1 text-center font-semibold">
                {t(shortMonthKey(i))}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, values], r) => (
            <tr key={label} className="border-b border-slate-100">
              <th scope="row" className="p-1 text-start font-semibold">
                {label}
              </th>
              {values.map((val, i) => (
                <td key={i} className="p-1 text-center" dir="ltr">
                  {fmt(val)}
                  {r === 0 && estimated[i] ? '*' : ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
