import { describe, expect, it } from 'vitest'
import { APP_URL, detectPlatform, isSamsungInternet, openInChromeUrl, whatsappShareUrl } from './install'

describe('detectPlatform', () => {
  it('recognises phones and tablets', () => {
    expect(detectPlatform('Mozilla/5.0 (Linux; Android 15; SM-A266B) AppleWebKit/537.36 Chrome/141 Mobile Safari/537.36')).toBe('android')
    expect(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')).toBe('ios')
    expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', 5)).toBe('ios')
    expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', 0)).toBe('desktop')
    expect(detectPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/141 Safari/537.36')).toBe('desktop')
  })
})

describe('whatsappShareUrl', () => {
  it('encodes the message including the link', () => {
    const url = whatsappShareUrl(`Try Solar Faisla: ${APP_URL}`)
    expect(url.startsWith('https://wa.me/?text=')).toBe(true)
    expect(decodeURIComponent(url.split('text=')[1])).toBe(`Try Solar Faisla: ${APP_URL}`)
  })
})

describe('Samsung Internet', () => {
  it('is detected from its user agent', () => {
    expect(isSamsungInternet('Mozilla/5.0 (Linux; Android 15; SM-A266B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0 Mobile Safari/537.36')).toBe(true)
    expect(isSamsungInternet('Mozilla/5.0 (Linux; Android 15; SM-A266B) AppleWebKit/537.36 Chrome/141 Mobile Safari/537.36')).toBe(false)
  })
  it('builds a Chrome link that falls back to the normal page', () => {
    expect(openInChromeUrl(`${APP_URL}/`)).toBe(
      `intent://solar-faisla.zeeshan4801.workers.dev/#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`${APP_URL}/`)};end`,
    )
  })
})
