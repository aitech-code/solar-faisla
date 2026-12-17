import { useRef, useState } from 'react'
import type { Quote } from '../engine/quotes'
import type { TranslationKey } from '../i18n/translations'
import { useLanguage } from '../i18n/useLanguage'
import { AiError, photoToDataUrl, readQuote } from '../lib/aiClient'

/** "Read a quotation with AI": adds a new quotation filled from a photo or pasted text; the existing checks then run on it. */
export function QuoteReader({ canAdd, max, nextNumber, onAdd }: { canAdd: boolean; max: number; nextNumber: number; onAdd: (q: Quote) => void }) {
  const { t } = useLanguage()
  const fileRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ key: TranslationKey; values?: Record<string, string | number>; tone: 'ok' | 'err' } | null>(null)

  const run = async (input: { image?: string; text?: string }) => {
    setBusy(true)
    setMessage(null)
    try {
      const r = await readQuote(input)
      if (!r.ok) return setMessage({ key: 'quote_ai_none', tone: 'err' })
      const label = t('quote_ai_label', { n: nextNumber })
      onAdd({ ...r.quote, id: `q-${Date.now().toString(36)}`, label })
      setText('')
      setMessage({ key: 'quote_ai_done', values: { label }, tone: 'ok' })
    } catch (e) {
      setMessage({ key: `ai_err_${e instanceof AiError ? e.code : 'bad_image'}` as TranslationKey, tone: 'err' })
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }
  const onFile = async (file: File | undefined) => {
    if (!file) return
    try {
      await run({ image: await photoToDataUrl(file) })
    } catch {
      setMessage({ key: 'ai_err_bad_image', tone: 'err' })
    }
  }

  return (
    <section aria-labelledby="quote-ai-h" className="rounded-2xl border border-sky-200 bg-sky-50 p-4">
      <h2 id="quote-ai-h" className="font-bold text-slate-900">
        <span aria-hidden="true">✨ </span>
        {t('quote_ai_button')}
      </h2>
      <p className="mt-1 text-sm text-slate-700">{t('quote_ai_hint')}</p>
      {!canAdd ? (
        <p className="mt-2 text-sm font-semibold text-amber-900">{t('quote_ai_full', { max })}</p>
      ) : (
        <>
          <input ref={fileRef} id="quote-ai-file" type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => onFile(e.target.files?.[0])} />
          <label
            htmlFor="quote-ai-file"
            className={'mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-brand-700 px-4 font-semibold text-white hover:bg-brand-800 has-focus-visible:outline-3 has-focus-visible:outline-sun-400' + (busy ? ' pointer-events-none opacity-60' : '')}
          >
            {busy ? t('quote_ai_working') : t('quote_ai_photo')}
          </label>
          <label htmlFor="quote-ai-text" className="mt-3 block text-sm font-semibold text-slate-800">
            {t('quote_ai_paste')}
          </label>
          <textarea id="quote-ai-text" value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={12000} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base" />
          <button type="button" disabled={busy || !text.trim()} onClick={() => run({ text })} className="mt-2 min-h-11 rounded-lg border border-brand-600 bg-white px-4 font-semibold text-brand-700 disabled:opacity-50">
            {t('quote_ai_read')}
          </button>
        </>
      )}
      <p className="mt-2 text-xs text-slate-600">{t('quote_ai_privacy')}</p>
      <div role="status" aria-live="polite">
        {message && <p className={'mt-2 text-sm font-semibold ' + (message.tone === 'ok' ? 'text-brand-800' : 'text-red-700')}>{t(message.key, message.values)}</p>}
      </div>
    </section>
  )
}
