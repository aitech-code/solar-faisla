/*
  Feedback form → Web3Forms (https://web3forms.com) → the owner's email.
  The access key is public by design: it only lets people SEND to the inbox
  it was created for, and the email address itself never appears in the app.
  Paste the key you receive from web3forms.com below.
*/
export const WEB3FORMS_ACCESS_KEY: string = '8af1da60-5553-420c-8888-924369fe2142'
export const WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit'

export type FeedbackUse = 'own_home' | 'compare_quotes' | 'installer' | 'curious'
export type WouldPay = 'yes' | 'maybe' | 'no'

export interface FeedbackForm {
  rating: number | null // 1–5
  use: FeedbackUse | ''
  improve: string
  wouldPay: WouldPay | ''
  name: string
  contact: string
  /** Hidden field: real people leave it empty, spam robots fill it in. */
  botcheck: string
}

export const EMPTY_FEEDBACK: FeedbackForm = { rating: null, use: '', improve: '', wouldPay: '', name: '', contact: '', botcheck: '' }

export const FEEDBACK_LIMITS = { improve: 1500, name: 80, contact: 120 } as const

export type FeedbackError = 'rating' | 'improve_long' | 'name_long' | 'contact_long'

export function validateFeedback(f: FeedbackForm): FeedbackError[] {
  const errors: FeedbackError[] = []
  if (f.rating === null || f.rating < 1 || f.rating > 5) errors.push('rating')
  if (f.improve.length > FEEDBACK_LIMITS.improve) errors.push('improve_long')
  if (f.name.length > FEEDBACK_LIMITS.name) errors.push('name_long')
  if (f.contact.length > FEEDBACK_LIMITS.contact) errors.push('contact_long')
  return errors
}

const USE_LABEL: Record<FeedbackUse, string> = {
  own_home: 'Planning solar for own home',
  compare_quotes: 'Comparing installer quotations',
  installer: 'Installer / consultant',
  curious: 'Just curious',
}

/** What is sent. English labels so every email reads the same. */
export function buildFeedbackPayload(
  f: FeedbackForm,
  ctx: { accessKey: string; language: string; city: string; appVersion: string },
): Record<string, string | boolean> {
  return {
    access_key: ctx.accessKey,
    subject: `Solar Faisla feedback: ${f.rating ?? '?'}/5${f.wouldPay === 'yes' ? ' (would pay for review)' : ''}`,
    from_name: 'Solar Faisla app',
    Rating: `${f.rating ?? '?'} / 5`,
    'Used it for': f.use ? USE_LABEL[f.use] : 'Not said',
    'What to improve': f.improve.trim() || '(nothing written)',
    'Would pay for an expert quotation review': f.wouldPay ? f.wouldPay : 'Not said',
    Name: f.name.trim() || '(not given)',
    'Contact for reply': f.contact.trim() || '(not given)',
    'App language': ctx.language,
    'City in calculator': ctx.city,
    'App version': ctx.appVersion,
    botcheck: f.botcheck !== '',
  }
}

export type SendResult = 'sent' | 'not_configured' | 'failed'

export async function sendFeedback(payload: Record<string, string | boolean>, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  if (!payload.access_key) return 'not_configured'
  try {
    const res = await fetchImpl(WEB3FORMS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    })
    const body = (await res.json().catch(() => null)) as { success?: boolean } | null
    return res.ok && body?.success === true ? 'sent' : 'failed'
  } catch {
    return 'failed'
  }
}
