import { Link, NavLink, Outlet } from 'react-router-dom'
import { useLanguage } from '../i18n/useLanguage'
import { ROUTES } from '../navigation'
import { DownloadAppButton } from './DownloadAppButton'
import { LanguageSwitcher } from './LanguageSwitcher'

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  'rounded-md px-3 py-2 text-sm font-semibold ' + (isActive ? 'bg-brand-900 text-white' : 'text-brand-50 hover:bg-brand-800')

/** Header + desktop navigation + content + footer + mobile bottom bar. */
export function Layout() {
  const { t } = useLanguage()
  const bottomItems = ROUTES.filter((r) => r.inBottomBar)

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only print:hidden focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2"
      >
        {t('skipToContent')}
      </a>

      <header className="sticky top-0 z-40 bg-brand-700 text-white shadow-sm print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-4">
          <Link to="/" className="flex min-w-0 items-center gap-2">
            <img src="/logo.svg" alt="" width={36} height={36} className="shrink-0 rounded-lg" />
            <span className="hidden text-lg font-bold leading-tight min-[400px]:inline">{t('appName')}</span>
            <span className="sr-only min-[400px]:hidden">{t('appName')}</span>
          </Link>
          <div className="flex items-center gap-2">
            <DownloadAppButton />
            <LanguageSwitcher />
          </div>
        </div>
        {/* Desktop / tablet navigation */}
        <nav aria-label={t('mainNavLabel')} className="hidden border-t border-white/10 md:block">
          <ul className="mx-auto flex max-w-5xl flex-wrap gap-1 px-4 py-2">
            <li>
              <NavLink to="/" end className={navLinkClass}>
                {t('nav_dashboard')}
              </NavLink>
            </li>
            {ROUTES.map((r) => (
              <li key={r.id}>
                <NavLink to={r.path} className={navLinkClass}>
                  {t(r.navKey)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-28 md:pb-10 print:max-w-none print:p-0">
        <Outlet />
      </main>

      <footer className="border-t border-brand-100 bg-white print:hidden px-4 pt-4 pb-24 text-center text-xs text-slate-600 md:pb-4">
        <div className="mx-auto max-w-5xl space-y-1">
          <p>{t('disclaimer')}</p>
          <p>{t('independence')}</p>
          <p className="text-slate-500">
            {t('versionNote')} ·{' '}
            <Link to="/feedback" className="font-semibold text-brand-700 underline">
              {t('card_feedback_title')}
            </Link>
          </p>
        </div>
      </footer>

      {/* Mobile bottom bar: the most-used sections, thumb-reachable */}
      <nav
        aria-label={t('mainNavLabel')}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-brand-100 bg-white md:hidden print:hidden"
      >
        <ul className="grid grid-cols-5">
          {[{ id: 'home', path: '/', navKey: 'nav_dashboard' as const, icon: '⌂' }, ...bottomItems].map((item) => (
            <li key={item.id}>
              <NavLink
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) =>
                  'flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold ' +
                  (isActive ? 'text-brand-700' : 'text-slate-600')
                }
              >
                <span aria-hidden="true" className="text-lg leading-none">
                  {item.icon}
                </span>
                <span className="truncate">{t(item.navKey)}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
