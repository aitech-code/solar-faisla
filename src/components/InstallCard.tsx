import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import { useLanguage } from '../i18n/useLanguage'
import {
  APP_URL,
  INSTALL_DISMISSED_KEY,
  canPromptInstall,
  detectPlatform,
  isSamsungInternet,
  isStandalone,
  openInChromeUrl,
  promptInstall,
  subscribeInstall,
  wasJustInstalled,
  whatsappShareUrl,
} from '../lib/install'

const btn = 'inline-flex min-h-12 items-center justify-center rounded-xl px-4 font-semibold'

function readDismissed(): boolean {
  try {
    return localStorage.getItem(INSTALL_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

/** Home-page card: install the app on a phone, and share it with others. */
export function InstallCard() {
  const { t } = useLanguage()
  const canPrompt = useSyncExternalStore(subscribeInstall, canPromptInstall, () => false)
  const justInstalled = useSyncExternalStore(subscribeInstall, wasJustInstalled, () => false)
  const location = useLocation()
  const ref = useRef<HTMLElement>(null)
  const [dismissed, setDismissed] = useState(readDismissed)
  // Opened from the header "Download app" button: always show the steps.
  const fromHeader = location.hash === '#install'
  useEffect(() => {
    if (fromHeader) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [fromHeader, location.key])
  const [copied, setCopied] = useState(false)
  const standalone = isStandalone()
  const platform = detectPlatform(navigator.userAgent, navigator.maxTouchPoints)
  const samsung = isSamsungInternet(navigator.userAgent)
  const shareText = t('inst_share_text', { url: APP_URL })

  const share = async () => {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> }
    if (nav.share) {
      try {
        await nav.share({ title: t('appName'), text: shareText })
        return
      } catch {
        return // user closed the share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(shareText)
      setCopied(true)
    } catch {
      /* clipboard blocked: the WhatsApp button still works */
    }
  }

  const dismiss = () => {
    setDismissed(true)
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, '1')
    } catch {
      /* ignore */
    }
  }

  const showInstall = !standalone && (!dismissed || fromHeader)

  return (
    <section ref={ref} id="install" aria-labelledby="install-heading" className="scroll-mt-24 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-brand-100">
      {justInstalled ? (
        <p role="status" className="font-semibold text-brand-800">✓ {t('inst_done')}</p>
      ) : (
        showInstall && (
          <>
            <h2 id="install-heading" className="text-lg font-bold text-slate-900">
              <span aria-hidden="true">📲 </span>
              {t('inst_title')}
            </h2>
            <p className="mt-1 text-sm text-slate-700">{t('inst_desc')}</p>
            {samsung ? (
              <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <p>{t('inst_samsung')}</p>
                <a href={openInChromeUrl(APP_URL + '/')} className={btn + ' mt-2 bg-brand-700 text-white hover:bg-brand-800'}>
                  {t('inst_openChrome')}
                </a>
              </div>
            ) : canPrompt ? (
              <button type="button" onClick={() => void promptInstall()} className={btn + ' mt-3 w-full bg-brand-700 text-white hover:bg-brand-800 sm:w-auto'}>
                {t('inst_button')}
              </button>
            ) : (
              <p className="mt-3 rounded-xl bg-brand-50 p-3 text-sm text-brand-900">
                {t(platform === 'ios' ? 'inst_ios_steps' : platform === 'android' ? 'inst_android_steps' : 'inst_desktop_steps')}
              </p>
            )}
          </>
        )
      )}
      {!showInstall && !justInstalled && (
        <h2 id="install-heading" className="text-lg font-bold text-slate-900">{t('inst_share')}</h2>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => void share()} className={btn + ' bg-brand-50 text-brand-800 ring-1 ring-brand-200'}>
          {t('inst_share')}
        </button>
        <a href={whatsappShareUrl(shareText)} target="_blank" rel="noopener noreferrer" className={btn + ' bg-[#075E54] text-white'}>
          {t('inst_whatsapp')}
        </a>
        {showInstall && !justInstalled && (
          <button type="button" onClick={dismiss} className={btn + ' text-slate-600'}>
            {t('inst_later')}
          </button>
        )}
      </div>
      {copied && <p role="status" className="mt-2 text-sm text-brand-800">{t('inst_copied')}</p>}
    </section>
  )
}
