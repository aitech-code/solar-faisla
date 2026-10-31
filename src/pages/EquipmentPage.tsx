import { EQUIPMENT_GUIDE } from '../content/equipmentGuide'
import { useLanguage } from '../i18n/useLanguage'

/** Plain-language guide to the equipment in a quotation. No brands are recommended. */
export function EquipmentPage() {
  const { t, language } = useLanguage()
  const sections = EQUIPMENT_GUIDE[language]
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">{t('card_equipment_title')}</h1>
        <p className="mt-1 text-slate-700">{t('eq_intro')}</p>
      </header>
      <nav aria-label={t('eq_contents')} className="flex flex-wrap gap-2">
        {sections.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="min-h-10 rounded-full bg-white px-3 py-2 text-sm font-semibold text-brand-800 ring-1 ring-brand-200">
            <span aria-hidden="true">{s.icon} </span>
            {s.title}
          </a>
        ))}
      </nav>
      {sections.map((s) => (
        <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-24 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-100 md:p-5">
          <h2 id={`${s.id}-h`} className="mb-3 text-lg font-bold text-slate-900">
            <span aria-hidden="true">{s.icon} </span>
            {s.title}
          </h2>
          <dl className="space-y-3">
            {s.points.map((p) => (
              <div key={p.heading}>
                <dt className="font-semibold text-brand-900">{p.heading}</dt>
                <dd className="text-slate-700">{p.text}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <p className="text-sm text-slate-600">{t('eq_independence')}</p>
    </div>
  )
}
