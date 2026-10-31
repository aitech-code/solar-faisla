import { useState, type ReactNode } from 'react'
import { findCity } from '../data/cities'
import type { TranslationKey } from '../i18n/translations'
import { useLanguage } from '../i18n/useLanguage'
import { loadStoredForm } from '../lib/calculatorForm'
import {
  EMPTY_FEEDBACK,
  FEEDBACK_LIMITS,
  WEB3FORMS_ACCESS_KEY,
  buildFeedbackPayload,
  sendFeedback,
  validateFeedback,
  type FeedbackForm,
  type FeedbackUse,
  type SendResult,
  type WouldPay,
} from '../lib/feedback'

const APP_VERSION = '1.3'
const inputClass = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-brand-600'
const USES: FeedbackUse[] = ['own_home', 'compare_quotes', 'installer', 'curious']
const PAY: WouldPay[] = ['yes', 'maybe', 'no']

/** One-minute feedback form. Sent by Web3Forms to the owner's email, which never appears in the app. */
export function FeedbackPage() {
  const { t, language } = useLanguage()
  const [form, setForm] = useState<FeedbackForm>(EMPTY_FEEDBACK)
  const [tried, setTried] = useState(false)
  const [state, setState] = useState<'idle' | 'sending' | SendResult>('idle')
  const configured = WEB3FORMS_ACCESS_KEY !== ''
  const errors = validateFeedback(form)
  const show = (e: string) => tried && errors.includes(e as never)
  const update = (patch: Partial<FeedbackForm>) => setForm((f) => ({ ...f, ...patch }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (errors.length > 0 || state === 'sending') return
    setState('sending')
    const payload = buildFeedbackPayload(form, {
      accessKey: WEB3FORMS_ACCESS_KEY,
      language,
      city: findCity(loadStoredForm().cityId).en,
      appVersion: APP_VERSION,
    })
    setState(await sendFeedback(payload))
  }

  if (state === 'sent') {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">{t('card_feedback_title')}</h1>
        <p role="status" className="rounded-xl border border-brand-200 bg-brand-50 p-4 font-semibold text-brand-900">
          ✓ {t('fb_sent')}
        </p>
        <button
          type="button"
          onClick={() => {
            setForm(EMPTY_FEEDBACK)
            setTried(false)
            setState('idle')
          }}
          className="min-h-12 rounded-xl bg-white px-4 font-semibold text-brand-800 ring-1 ring-brand-200"
        >
          {t('fb_another')}
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">{t('card_feedback_title')}</h1>
        <p className="mt-1 text-slate-700">{t('fb_intro')}</p>
      </header>

      {!configured && <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{t('fb_notConfigured')}</p>}

      <Card>
        <fieldset aria-describedby="fb-rating-hint">
          <legend className="font-semibold text-slate-800">{t('fb_rating')} *</legend>
          <p id="fb-rating-hint" className="text-sm text-slate-600">{t('fb_rating_hint')}</p>
          <div className="mt-2 flex gap-2" dir="ltr">
            {[1, 2, 3, 4, 5].map((n) => (
              <label
                key={n}
                className={
                  'flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl text-lg font-bold ring-1 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-sun-400 ' +
                  (form.rating === n ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-800 ring-slate-300')
                }
              >
                <input type="radio" name="rating" value={n} checked={form.rating === n} onChange={() => update({ rating: n })} className="sr-only" />
                <span aria-hidden="true">{n}</span>
                <span className="sr-only">{t('fb_rating_n', { n })}</span>
              </label>
            ))}
          </div>
          {show('rating') && <p className="mt-1 text-sm text-red-700">{t('fb_err_rating')}</p>}
        </fieldset>
      </Card>

      <Card>
        <Choice legend={t('fb_use')} name="use" options={USES.map((u) => [u, t(`fb_use_${u}` as TranslationKey)])} value={form.use} onChange={(v) => update({ use: v as FeedbackUse })} />
      </Card>

      <Card>
        <label className="block">
          <span className="font-semibold text-slate-800">{t('fb_improve')}</span>
          <textarea className={inputClass + ' min-h-28'} value={form.improve} maxLength={FEEDBACK_LIMITS.improve + 50} onChange={(e) => update({ improve: e.target.value })} />
        </label>
        {show('improve_long') && <p className="mt-1 text-sm text-red-700">{t('fb_err_long')}</p>}
      </Card>

      <Card>
        <Choice legend={t('fb_wouldPay')} name="pay" options={PAY.map((p) => [p, t(`fb_pay_${p}` as TranslationKey)])} value={form.wouldPay} onChange={(v) => update({ wouldPay: v as WouldPay })} />
      </Card>

      <Card>
        <label className="block">
          <span className="font-semibold text-slate-800">{t('fb_name')}</span>
          <input className={inputClass} value={form.name} maxLength={FEEDBACK_LIMITS.name} autoComplete="name" onChange={(e) => update({ name: e.target.value })} />
        </label>
        <label className="mt-4 block">
          <span className="font-semibold text-slate-800">{t('fb_contact')}</span>
          <input className={inputClass} dir="ltr" value={form.contact} maxLength={FEEDBACK_LIMITS.contact} autoComplete="email" onChange={(e) => update({ contact: e.target.value })} />
        </label>
        {/* Spam trap: hidden from people and screen readers. */}
        <input type="checkbox" name="botcheck" tabIndex={-1} aria-hidden="true" className="hidden" checked={form.botcheck !== ''} onChange={(e) => update({ botcheck: e.target.checked ? 'on' : '' })} />
        <p className="mt-3 text-sm text-slate-600">{t('fb_privacy')}</p>
      </Card>

      <div>
        <button type="submit" disabled={state === 'sending' || !configured} className="min-h-12 w-full rounded-xl bg-brand-700 px-5 font-bold text-white hover:bg-brand-800 disabled:opacity-60 sm:w-auto">
          {state === 'sending' ? t('fb_sending') : t('fb_send')}
        </button>
        <p role="status" className="mt-2 text-sm text-red-700">
          {state === 'failed' && t('fb_failed')}
          {state === 'not_configured' && t('fb_notConfigured')}
        </p>
      </div>
    </form>
  )
}

function Choice({ legend, name, options, value, onChange }: { legend: string; name: string; options: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <fieldset>
      <legend className="font-semibold text-slate-800">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map(([v, label]) => (
          <label
            key={v}
            className={'flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 py-2 ring-1 ' + (value === v ? 'bg-brand-50 font-semibold text-brand-900 ring-brand-500' : 'bg-white text-slate-800 ring-slate-300')}
          >
            <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Card({ children }: { children: ReactNode }) {
  return <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-100 md:p-5">{children}</section>
}
