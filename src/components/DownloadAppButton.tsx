import { useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '../i18n/useLanguage'
import { canPromptInstall, isSamsungInternet, isStandalone, promptInstall, subscribeInstall, wasJustInstalled } from '../lib/install'

/** Header button: "Download app" on phones and computers. Hidden once the app is installed. */
export function DownloadAppButton() {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const canPrompt = useSyncExternalStore(subscribeInstall, canPromptInstall, () => false)
  const installed = useSyncExternalStore(subscribeInstall, wasJustInstalled, () => false)
  if (isStandalone() || installed) return null

  const onClick = () => {
    // One tap installs where the browser allows it (Chrome/Edge on Android and PC);
    // otherwise show the install steps on the home page.
    if (canPrompt && !isSamsungInternet(navigator.userAgent)) void promptInstall()
    else navigate('/#install')
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg bg-sun-400 px-3 text-sm font-bold text-brand-900 hover:bg-sun-300"
    >
      <span aria-hidden="true">⬇</span>
      {t('inst_download')}
    </button>
  )
}
