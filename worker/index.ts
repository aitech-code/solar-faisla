/*
  Solar Faisla Cloudflare Worker.
  - Serves the app (static files in dist/) exactly as before.
  - /api/* : the AI agents. The Groq key lives here as a secret (GROQ_API_KEY);
    the browser never sees it. Photos are sent to Groq to be read and are not stored.
*/
import { MAX_AGENT_STEPS, parseJsonObject, runAgent, type ChatFn, type ChatMessage } from '../src/ai/agent'
import { BILL_PROMPT, normalizeBillReading } from '../src/ai/billExtract'
import { DEFAULT_FALLBACK_MODELS, DEFAULT_GROQ_MODEL, GroqError, groqChat } from '../src/ai/groq'
import { QUOTE_PROMPT, normalizeQuoteReading } from '../src/ai/quoteExtract'

export interface Env {
  ASSETS: { fetch: (req: Request) => Promise<Response> }
  GROQ_API_KEY?: string
  GROQ_MODEL?: string
  /** Comma-separated text-only backup models, tried when the main model is busy. */
  GROQ_FALLBACK_MODELS?: string
}

export const LIMITS = {
  bodyBytes: 6_000_000,
  imageChars: 5_500_000,
  textChars: 12_000,
  historyMessages: 12,
  messageChars: 4_000,
  contextChars: 4_000,
} as const

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })

const IMAGE_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/

async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  const len = Number(req.headers.get('content-length') ?? '0')
  if (len > LIMITS.bodyBytes) return null
  const text = await req.text()
  if (text.length > LIMITS.bodyBytes) return null
  try {
    const v: unknown = JSON.parse(text)
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function errorResponse(e: unknown): Response {
  if (e instanceof GroqError) {
    if (e.status === 429) return json({ error: 'busy', message: 'The AI service is busy. Please try again in a minute.' }, 429)
    if (e.status === 401 || e.status === 403) return json({ error: 'not_configured', message: 'The AI service key is not set up correctly.' }, 503)
    return json({ error: 'ai_failed', message: 'The AI service did not answer. Please try again.' }, 502)
  }
  return json({ error: 'failed', message: 'Something went wrong. Please try again.' }, 500)
}

export async function handleApi(req: Request, env: Env, chatOverride?: ChatFn): Promise<Response> {
  const url = new URL(req.url)
  const path = url.pathname
  const key = env.GROQ_API_KEY
  const model = env.GROQ_MODEL || DEFAULT_GROQ_MODEL

  if (path === '/api/health' && req.method === 'GET') return json({ ok: true, ai: Boolean(key || chatOverride), model })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  // Same-origin only: the app's own pages call these endpoints.
  const origin = req.headers.get('origin')
  if (origin && origin !== url.origin) return json({ error: 'origin' }, 403)
  if (!key && !chatOverride) return json({ error: 'not_configured', message: 'AI is not set up yet (missing GROQ_API_KEY).' }, 503)
  const fallbacks = (env.GROQ_FALLBACK_MODELS ?? DEFAULT_FALLBACK_MODELS.join(','))
    .split(',')
    .map((m) => m.trim())
    .filter((m) => m && m !== model)
  // Photos need the vision model; text questions can also use the backup models.
  const chat = chatOverride ?? groqChat(key as string, model)
  const textChat = chatOverride ?? groqChat(key as string, [model, ...fallbacks])

  const body = await readBody(req)
  if (!body) return json({ error: 'bad_request', message: 'The request was too large or not valid.' }, 400)

  try {
    if (path === '/api/bill') {
      const image = body.image
      if (typeof image !== 'string' || image.length > LIMITS.imageChars || !IMAGE_RE.test(image)) {
        return json({ error: 'bad_image', message: 'Please send a JPEG, PNG or WebP photo under 4 MB.' }, 400)
      }
      const res = await chat({
        messages: [
          { role: 'system', content: BILL_PROMPT },
          { role: 'user', content: [{ type: 'text', text: 'Read this electricity bill.' }, { type: 'image_url', image_url: { url: image } }] },
        ],
        response_format: { type: 'json_object' },
        temperature: 0,
        max_tokens: 1200,
      })
      return json({ reading: normalizeBillReading(parseJsonObject(res.message.content)) })
    }

    if (path === '/api/quote') {
      const image = typeof body.image === 'string' ? body.image : null
      const text = typeof body.text === 'string' ? body.text.slice(0, LIMITS.textChars) : null
      if (image && (image.length > LIMITS.imageChars || !IMAGE_RE.test(image))) {
        return json({ error: 'bad_image', message: 'Please send a JPEG, PNG or WebP photo under 4 MB.' }, 400)
      }
      if (!image && !text?.trim()) return json({ error: 'bad_request', message: 'Send a photo or paste the quotation text.' }, 400)
      const res = await (image ? chat : textChat)({
        messages: [
          { role: 'system', content: QUOTE_PROMPT },
          {
            role: 'user',
            content: image
              ? [{ type: 'text', text: 'Read this solar quotation.' }, { type: 'image_url', image_url: { url: image } }]
              : `Read this solar quotation:\n\n${text}`,
          },
        ],
        response_format: { type: 'json_object' },
        temperature: 0,
        max_tokens: 1500,
      })
      const id = `ai-${Date.now().toString(36)}`
      return json({ reading: normalizeQuoteReading(parseJsonObject(res.message.content), id, '') })
    }

    if (path === '/api/agent') {
      const language = body.language === 'ur' ? 'ur' : 'en'
      const context = typeof body.context === 'string' ? body.context.slice(0, LIMITS.contextChars) : ''
      const raw = Array.isArray(body.messages) ? body.messages.slice(-LIMITS.historyMessages) : []
      const history: ChatMessage[] = []
      for (const m of raw) {
        if (!m || typeof m !== 'object') continue
        const { role, content } = m as { role?: unknown; content?: unknown }
        if ((role === 'user' || role === 'assistant') && typeof content === 'string' && content.trim()) {
          history.push({ role, content: content.slice(0, LIMITS.messageChars) })
        }
      }
      if (history.length === 0 || history[history.length - 1].role !== 'user') {
        return json({ error: 'bad_request', message: 'Ask a question first.' }, 400)
      }
      const result = await runAgent({ chat: textChat, history, language, context, maxSteps: MAX_AGENT_STEPS })
      return json(result)
    }

    return json({ error: 'not_found' }, 404)
  } catch (e) {
    return errorResponse(e)
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    if (url.pathname.startsWith('/api/')) return handleApi(req, env)
    return env.ASSETS.fetch(req)
  },
}
