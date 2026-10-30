import { Link } from 'react-router-dom'
import { useLanguage } from '../i18n/useLanguage'
import type { Section } from '../navigation'

/** Honest placeholder: says clearly that the section is not built yet. */
export function ComingSoonPage({ section }: { section: Section }) {
  const { t } = useLanguage()
  return (
    <section aria-labelledby="page-heading" className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-brand-100">
      <span aria-hidden="true" className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-3xl">
        {section.icon}
      </span>
      <h1 id="page-heading" className="mt-3 text-xl font-bold">
        {t(section.titleKey)}
      </h1>
      <p className="mt-2 text-slate-600">{t(section.descKey)}</p>
      <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{t('pageComingBody', { phase: section.phase })}</p>
      <Link to="/" className="mt-4 inline-block font-semibold text-brand-700 underline">
        {t('backHome')}
      </Link>
    </section>
  )
}
