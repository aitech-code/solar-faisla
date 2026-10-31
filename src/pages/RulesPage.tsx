import type { ReactNode } from 'react'
import { useReferenceData } from '../data/referenceContext'
import { NEPRA_PROSUMER_2026 } from '../data/regulations'
import { CITIES, DISCOS, solarFor } from '../data/cities'
import type { Slab } from '../data/tariffs'
import type { TranslationKey } from '../i18n/translations'
import { useLanguage } from '../i18n/useLanguage'

const fmt = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n)

/** Transparency page: every rate and rule the app uses, with its source and status. */
export function RulesPage() {
  const { t, language } = useLanguage()
  const { tariff, tariffOrigin, exportRate } = useReferenceData()
  const verified = tariff.verification.status === 'verified'

  const slabLabel = (slabs: Slab[], i: number) => {
    const from = i === 0 ? 1 : (slabs[i - 1].upTo ?? 0) + 1
    const to = slabs[i].upTo
    return to === null ? t('rules_above', { n: from - 1 }) : t('rules_range', { from, to })
  }
  const group = (titleKey: TranslationKey, slabs: Slab[]) =>
    slabs.map((s, i) => (
      <tr key={`${titleKey}-${i}`} className="border-t border-slate-100">
        <td className="p-2">{i === 0 ? <span className="font-semibold">{t(titleKey)}</span> : null}</td>
        <td className="p-2">{slabLabel(slabs, i)}</td>
        <td className="p-2 text-end" dir="ltr">{fmt(s.rate)}</td>
        <td className="p-2 text-end" dir="ltr">{s.fixedPerKW ? fmt(s.fixedPerKW) : '—'}</td>
      </tr>
    ))

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">{t('rules_title')}</h1>
        <p className="mt-1 text-slate-700">{t('rules_intro')}</p>
      </header>

      <Card title={t('rules_tariff_title')}>
        <p className={'mb-3 rounded-xl border p-3 text-sm ' + (verified ? 'border-brand-200 bg-brand-50 text-brand-900' : 'border-amber-300 bg-amber-50 text-amber-900')}>
          <span className="font-semibold">{t(verified ? 'rules_verified' : 'rules_unverified')}</span> {tariff.source.reference} ·{' '}
          {tariff.source.documentDate || tariff.effectiveFrom}
          <span className="block">{tariff.source.title}</span>
          {tariff.source.location && <span className="block text-xs">{tariff.source.location}</span>}
          <span className="block text-xs">{t(tariffOrigin === 'database' ? 'rules_origin_db' : 'rules_origin_builtin')}</span>
        </p>
        <div className="overflow-x-auto" tabIndex={0}>
          <table className="w-full min-w-[22rem] text-sm">
            <thead>
              <tr className="text-slate-600">
                <th scope="col" className="p-2 text-start">{t('rules_col_type')}</th>
                <th scope="col" className="p-2 text-start">{t('rules_col_units')}</th>
                <th scope="col" className="p-2 text-end">{t('rules_col_rate')}</th>
                <th scope="col" className="p-2 text-end">{t('rules_col_fixed')}</th>
              </tr>
            </thead>
            <tbody>
              {group('fin_cat_lifeline', tariff.lifeline)}
              {group('fin_cat_protected', tariff.protected)}
              {group('fin_cat_unprotected', tariff.unprotected)}
              <tr className="border-t border-slate-100">
                <td className="p-2 font-semibold">{t('rules_tou', { kw: tariff.touFromSanctionedKW })}</td>
                <td className="p-2">{t('rules_peak')} / {t('rules_offpeak')}</td>
                <td className="p-2 text-end" dir="ltr">{fmt(tariff.tou.peak)} / {fmt(tariff.tou.offPeak)}</td>
                <td className="p-2 text-end" dir="ltr">{fmt(tariff.tou.fixedPerKW)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul className="mt-3 list-disc space-y-1 ps-5 text-sm text-slate-700">
          <li>{t('rules_note_protected')}</li>
          <li>{t('rules_note_fixed', { share: tariff.tou.fixedLoadShare * 100 })}</li>
          <li>{t('rules_note_minimum', { single: tariff.minimumCharge.single, three: tariff.minimumCharge.three })}</li>
          <li>{t('rules_note_taxes')}</li>
        </ul>
      </Card>

      <Card title={t('rules_export_title')}>
        <p className={'rounded-xl border p-3 text-sm ' + (exportRate.verified ? 'border-brand-200 bg-brand-50 text-brand-900' : 'border-amber-300 bg-amber-50 text-amber-900')}>
          <span className="font-semibold">{t(exportRate.verified ? 'rules_verified' : 'rules_unverified')}</span>{' '}
          {t('rules_export_value', { rate: exportRate.rate })}
          <span className="block text-xs">{exportRate.source}</span>
        </p>
      </Card>

      <Card title={t('rules_nepra_title')}>
        <p className="mb-2 text-sm text-slate-600">
          {NEPRA_PROSUMER_2026.source.title} · {NEPRA_PROSUMER_2026.source.reference} · {NEPRA_PROSUMER_2026.source.documentDate}
        </p>
        <ul className="list-disc space-y-1 ps-5 text-sm text-slate-800">
          <li>{t('rules_n_phase')}</li>
          <li>{t('rules_n_load')}</li>
          <li>{t('rules_n_transformer', { pct: NEPRA_PROSUMER_2026.transformerCapPct })}</li>
          <li>{t('rules_n_billing')}</li>
          <li>{t('rules_n_credit')}</li>
          <li>{t('rules_n_term', { years: NEPRA_PROSUMER_2026.agreementYears })}</li>
          <li>{t('rules_n_inverter')}</li>
          <li>{t('rules_n_disconnect')}</li>
          <li>{t('rules_n_existing')}</li>
        </ul>
      </Card>

      <Card title={t('rules_cities_title')}>
        <p className="mb-2 text-sm text-slate-700">{t('rules_cities_intro', { date: solarFor('karachi')?.fetchedAt.slice(0, 10) ?? '—' })}</p>
        <div className="overflow-x-auto" tabIndex={0}>
          <table className="w-full min-w-[20rem] text-sm">
            <thead>
              <tr className="text-slate-600">
                <th scope="col" className="p-2 text-start">{t('rules_col_city')}</th>
                <th scope="col" className="p-2 text-start">{t('rules_col_disco')}</th>
                <th scope="col" className="p-2 text-end">{t('rules_col_yield')}</th>
              </tr>
            </thead>
            <tbody>
              {CITIES.map((c) => {
                const s = solarFor(c.id)
                return (
                  <tr key={c.id} className="border-t border-slate-100">
                    <td className="p-2">{c[language]}</td>
                    <td className="p-2">{language === 'ur' ? DISCOS[c.disco].ur : c.disco === 'KE' ? 'K-Electric' : c.disco}</td>
                    <td className="p-2 text-end" dir="ltr">{s ? fmt(s.annualKWhPerKWp) : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">{t('rules_upcoming')}</p>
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
