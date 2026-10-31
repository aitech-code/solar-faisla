/*
  "Install as app" helpers for mobile users.
  Chrome/Edge/Samsung Internet on Android fire `beforeinstallprompt`; we keep it
  so the app can show its own Install button. iPhone Safari has no such event,
  so we show the Share → Add to Home Screen steps instead.
*/

export const APP_URL = 'https://solar-faisla.zeeshan4801.workers.dev'
export const INSTALL_DISMISSED_KEY = 'solar-faisla:installDismissed:v1'

export type InstallPlatform = 'ios' | 'android' | 'desktop'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: InstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

/** Call once at start-up, before React renders (the event can fire very early). */
export function captureInstallPrompt(): void {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as InstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    installed = true
    deferred = null
    notify()
  })
}

export function subscribeInstall(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const canPromptInstall = () => deferred !== null
export const wasJustInstalled = () => installed

/** Shows the browser's own install dialog. Returns true if the user accepted. */
export async function promptInstall(): Promise<boolean> {
  const e = deferred
  if (!e) return false
  deferred = null
  notify()
  await e.prompt()
  const choice = await e.userChoice
  return choice.outcome === 'accepted'
}

/** True when the app is already running from the home-screen icon. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true
}

export function detectPlatform(userAgent: string, maxTouchPoints = 0): InstallPlatform {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios'
  // iPadOS reports itself as a Mac with touch.
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) return 'ios'
  if (/Android/i.test(userAgent)) return 'android'
  return 'desktop'
}

/**
 * Samsung Internet packages installed web apps itself, and on recent Android
 * Google Play Protect blocks that package ("Unsafe app blocked … built for an
 * older version of Android"). Chrome's packages are not affected.
 */
export function isSamsungInternet(userAgent: string): boolean {
  return /SamsungBrowser/i.test(userAgent)
}

/** Opens the current page in Chrome on Android (intent link). */
export function openInChromeUrl(url: string): string {
  const u = new URL(url)
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`
}

/** WhatsApp share link with a ready-made message. */
export function whatsappShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`
}
