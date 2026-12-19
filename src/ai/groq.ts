/*
  Groq API client (OpenAI-compatible). Runs ONLY in the Cloudflare Worker,
  where the API key is kept as a secret; the browser never sees the key.
*/
import type { ChatFn, ChatRequest, ChatResponse } from './agent'

export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
/** Groq's image-capable model as of Dec 2026 (console.groq.com/docs/vision); override with GROQ_MODEL. */
export const DEFAULT_GROQ_MODEL = 'qwen/qwen3.8-27b'

export class GroqError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/** How long Groq asks us to wait (seconds), from the retry-after header or "try again in 7.5s" in the body. */
export function retryAfterSeconds(header: string | null, body: string): number | null {
  const h = header ? Number(header) : NaN
  if (Number.isFinite(h) && h >= 0) return h
  const m = /try again in (?:(\d+)m)?([\d.]+)(ms|s)/i.exec(body)
  if (!m) return null
  const mins = m[1] ? Number(m[1]) : 0
  const val = Number(m[3] === 'ms' ? Number(m[2]) / 1000 : m[2])
  return mins * 60 + val
}

/** Free-tier limits are per minute: wait and retry a "busy" (429) answer, but never longer than this in total. */
export const RETRY_BUDGET_S = 40
const MAX_RETRIES = 3
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export function groqChat(
  apiKey: string,
  model: string,
  fetchImpl: typeof fetch = fetch,
  wait: (ms: number) => Promise<void> = sleep,
): ChatFn {
  return async (req: ChatRequest): Promise<ChatResponse> => {
    let waited = 0
    for (let attempt = 0; ; attempt++) {
      const res = await fetchImpl(GROQ_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, ...req }),
      })
      if (!res.ok) {
        const body = await res.text().catch(() => '')
        if (res.status === 429 && attempt < MAX_RETRIES) {
          const s = Math.max(1, Math.ceil(retryAfterSeconds(res.headers.get('retry-after'), body) ?? 5 * (attempt + 1)))
          if (waited + s <= RETRY_BUDGET_S) {
            waited += s
            await wait(s * 1000)
            continue
          }
        }
        throw new GroqError(`Groq answered ${res.status}: ${body.slice(0, 300)}`, res.status)
      }
      const json = (await res.json()) as { choices?: { message?: ChatResponse['message'] }[] }
      const message = json.choices?.[0]?.message
      if (!message) throw new GroqError('Groq returned no message', 502)
      return { message }
    }
  }
}
