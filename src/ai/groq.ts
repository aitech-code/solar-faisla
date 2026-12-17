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

export function groqChat(apiKey: string, model: string, fetchImpl: typeof fetch = fetch): ChatFn {
  return async (req: ChatRequest): Promise<ChatResponse> => {
    const res = await fetchImpl(GROQ_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, ...req }),
    })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      throw new GroqError(`Groq answered ${res.status}: ${body.slice(0, 300)}`, res.status)
    }
    const json = (await res.json()) as { choices?: { message?: ChatResponse['message'] }[] }
    const message = json.choices?.[0]?.message
    if (!message) throw new GroqError('Groq returned no message', 502)
    return { message }
  }
}
