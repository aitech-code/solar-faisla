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

/** Free-tier limits are per minute: never wait longer than this in total for one AI call. */
export const RETRY_BUDGET_S = 30
/** Text-only backup models with their own free-tier limits (used by the adviser and pasted quotes, never for photos). */
export const DEFAULT_FALLBACK_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b']
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** A failure worth trying again: the model wrote a broken tool call, or Groq had a hiccup. */
const isGlitch = (status: number, body: string) =>
  status >= 500 || (status === 400 && /tool_use_failed|failed_generation|output_parse_failed/i.test(body))

/**
 * Chat with Groq. `model` may be a list: when the first model is busy (429) or glitches,
 * the next one answers. If all are busy, wait the shortest time Groq asks for and go round again.
 */
export function groqChat(
  apiKey: string,
  model: string | string[],
  fetchImpl: typeof fetch = fetch,
  wait: (ms: number) => Promise<void> = sleep,
): ChatFn {
  const models = (Array.isArray(model) ? model : [model]).filter(Boolean)
  return async (req: ChatRequest): Promise<ChatResponse> => {
    let waited = 0
    let last: GroqError | null = null
    for (let round = 0; round < 3; round++) {
      let shortestWait = Infinity
      for (const m of models) {
        for (let attempt = 0; attempt < 2; attempt++) {
          const res = await fetchImpl(GROQ_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
            body: JSON.stringify({ model: m, ...req }),
          })
          if (res.ok) {
            const json = (await res.json()) as { choices?: { message?: ChatResponse['message'] }[] }
            const message = json.choices?.[0]?.message
            if (message) return { message: { role: 'assistant', content: message.content ?? null, tool_calls: message.tool_calls } }
            last = new GroqError('Groq returned no message', 502)
            break
          }
          const body = await res.text().catch(() => '')
          last = new GroqError(`Groq (${m}) answered ${res.status}: ${body.slice(0, 300)}`, res.status)
          if (res.status === 429) {
            const s = Math.max(1, Math.ceil(retryAfterSeconds(res.headers.get('retry-after'), body) ?? 5))
            shortestWait = Math.min(shortestWait, s)
            // A wait of a second or two is cheaper than switching model; otherwise try the next model.
            if (attempt === 0 && s <= 2 && waited + s <= RETRY_BUDGET_S) {
              waited += s
              await wait(s * 1000)
              continue
            }
            break
          }
          if (isGlitch(res.status, body)) {
            if (attempt === 0) {
              await wait(800)
              continue
            }
            break
          }
          throw last // e.g. 401 wrong key, 413 too large: retrying will not help
        }
      }
      // Every model failed this round. If they were busy, wait the shortest time asked and go again.
      if (last?.status === 429 && Number.isFinite(shortestWait) && waited + shortestWait <= RETRY_BUDGET_S) {
        waited += shortestWait
        await wait(shortestWait * 1000)
        continue
      }
      break
    }
    throw last ?? new GroqError('Groq did not answer', 502)
  }
}
