import { Link } from 'react-router-dom'
import { InstallCard } from '../components/InstallCard'
import { useLanguage } from '../i18n/useLanguage'
import { CURRENT_PHASE, SECTIONS } from '../navigation'

/** Module A: dashboard. Tools show which phase makes them available — nothing pretends to work early. */
export function DashboardPage() {
  const { t } = useLanguage()

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 to-brand-900 p-5 text-white shadow-sm">
        <h1 className="text-2xl font-bold">{t('appName')}</h1>
        <p className="mt-1 text-brand-50">{t('tagline')}</p>
        <p className="mt-3 text-sm text-brand-100">{t('areaNotice')}</p>
        <Link
          to="/calculator"
          className="mt-4 inline-flex min-h-12 items-center rounded-xl bg-sun-400 px-5 font-bold text-brand-900 shadow hover:bg-sun-300"
        >
          {t('startButton')}
        </Link>
        <Link
          to="/assistant"
          className="ms-2 mt-4 inline-flex min-h-12 items-center rounded-xl bg-white/15 px-5 font-bold text-white ring-1 ring-white/40 hover:bg-white/25"
        >
          <span aria-hidden="true">✨&nbsp;</span>
          {t('nav_assistant')}
        </Link>
      </section>

      <InstallCard />

      {/* Regulation notice */}
      <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
        <span aria-hidden="true">⚠ </span>
        {t('rulesNotice')}
      </p>

      {/* How it works */}
      <section aria-labelledby="steps-heading" className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-brand-100">
        <h2 id="steps-heading" className="mb-3 text-lg font-bold text-slate-900">
          {t('stepsHeading')}
        </h2>
        <ol className="grid gap-3 md:grid-cols-3">
          {(['step1', 'step2', 'step3'] as const).map((key, i) => (
            <li key={key} className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-800">
                {i + 1}
              </span>
              <span className="text-slate-700">{t(key)}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Tools */}
      <section aria-labelledby="tools-heading">
        <h2 id="tools-heading" className="mb-3 text-lg font-bold text-slate-900">
          {t('toolsHeading')}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <li>
            <ToolCard to="/calculator" icon="＋" title={t('card_newProject_title')} desc={t('card_newProject_desc')} phase={4} />
          </li>
          {SECTIONS.filter((s) => s.id !== 'rules').map((s) => (
            <li key={s.id}>
              <ToolCard to={s.path} icon={s.icon} title={t(s.titleKey)} desc={t(s.descKey)} phase={s.phase} />
            </li>
          ))}
        </ul>
      </section>

      <p className="text-center text-sm text-slate-600">{t('privacy')}</p>
    </div>
  )
}

function ToolCard({ to, icon, title, desc, phase }: { to: string; icon: string; title: string; desc: string; phase: number }) {
  const { t } = useLanguage()
  return (
    <Link
      to={to}
      className="flex h-full flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-100 transition hover:ring-brand-500"
    >
      <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-xl text-brand-700">
        {icon}
      </span>
      <span className="font-bold text-slate-900">{title}</span>
      <span className="text-sm text-slate-600">{desc}</span>
      {phase <= CURRENT_PHASE ? (
        <span className="mt-auto inline-flex w-fit rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-800">
          {t('availableNow')}
        </span>
      ) : (
        <span className="mt-auto inline-flex w-fit rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
          {t('comingInPhase', { phase })}
        </span>
      )}
    </Link>
  )
}
