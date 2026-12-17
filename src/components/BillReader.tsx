import { useRef, useState } from 'react'
import type { BillReading } from '../ai/billExtract'
import type { TranslationKey } from '../i18n/translations'
import { useLanguage } from '../i18n/useLanguage'
import { AiError, photoToDataUrl, readBill } from '../lib/aiClient'

/** "Read my bill photo with AI": shows what was read and fills the calculator only after the person confirms. */
export function BillReader({ onApply }: { onApply: (r: BillReading) => void }) {
  const { t } = useLanguage()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<TranslationKey | null>(null)
  const [reading, setReading] = useState<BillReading | null>(null)
  const [applied, setApplied] = useState(false)

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError(null)
    setReading(null)
    setApplied(false)
    try {
      setReading(await readBill(await photoToDataUrl(file)))
    } catch (e) {
      setError(`ai_err_${e instanceof AiError ? e.code : 'bad_image'}` as TranslationKey)
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="mb-4 rounded-xl border border-sky-200 bg-sky-50 p-3">
      <input ref={fileRef} id="bill-ai" type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => onFile(e.target.files?.[0])} />
      <label
        htmlFor="bill-ai"
        className={'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-brand-700 px-4 font-semibold text-white hover:bg-brand-800 has-focus-visible:outline-3 has-focus-visible:outline-sun-400' + (busy ? ' pointer-events-none opacity-60' : '')}
      >
        <span aria-hidden="true">✨</span>
        {busy ? t('bill_ai_working') : t('bill_ai_button')}
      </label>
      <p className="mt-2 text-sm text-slate-700">{t('bill_ai_hint')}</p>
      <p className="mt-1 text-xs text-slate-600">{t('bill_ai_privacy')}</p>
      <div role="status" aria-live="polite">
        {error && <p className="mt-2 text-sm font-semibold text-red-700">{t(error)}</p>}
        {applied && <p className="mt-2 text-sm font-semibold text-brand-800">✓ {t('bill_ai_used')}</p>}
      </div>
      {reading && !applied && (
        <div className="mt-3 rounded-lg bg-white p-3 ring-1 ring-slate-200">
          {reading.warnings.length > 0 && (
            <ul className="mb-2 list-disc ps-5 text-sm text-amber-900">
              {reading.warnings.map((w) => (
                <li key={w}>{t(`bill_ai_w_${w}` as TranslationKey)}</li>
              ))}
            </ul>
          )}
          {reading.ok && (
            <>
              <p className="text-sm font-semibold">{t('bill_ai_found', { count: reading.knownMonths })}</p>
              <dl className="mt-2 grid grid-cols-3 gap-x-3 gap-y-1 text-sm sm:grid-cols-6">
                {reading.months.map((m, i) => (
                  <div key={i}>
                    <dt className="text-xs text-slate-600">{t(`monthShort_${i}` as TranslationKey)}</dt>
                    <dd className="font-semibold" dir="ltr">{m ?? '—'}</dd>
                  </div>
                ))}
              </dl>
              {reading.sanctionedLoadKW !== null && <p className="mt-2 text-sm">{t('bill_ai_load', { kw: reading.sanctionedLoadKW })}</p>}
              {reading.phase && <p className="text-sm">{t('bill_ai_phase', { phase: t(`calc_phase_${reading.phase}` as TranslationKey) })}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onApply(reading)
                    setApplied(true)
                  }}
                  className="min-h-11 rounded-lg bg-brand-700 px-4 font-semibold text-white hover:bg-brand-800"
                >
                  {t('bill_ai_use')}
                </button>
                <button type="button" onClick={() => setReading(null)} className="min-h-11 rounded-lg border border-slate-300 px-4 font-semibold text-slate-700">
                  {t('bill_ai_cancel')}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
