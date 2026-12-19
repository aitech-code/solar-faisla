/*
  Browser side of the AI features. Calls the app's own /api/* endpoints
  (Cloudflare Worker); the AI key never reaches the browser.
*/
import type { AgentStep } from '../ai/agent'
import type { BillReading } from '../ai/billExtract'
import type { QuoteReading } from '../ai/quoteExtract'

export type AiErrorCode = 'offline' | 'busy' | 'not_configured' | 'bad_image' | 'failed'
export class AiError extends Error {
  readonly code: AiErrorCode
  constructor(code: AiErrorCode) {
    super(code)
    this.code = code
  }
}

async function post<T>(path: string, body: unknown, fetchImpl: typeof fetch = fetch): Promise<T> {
  let res: Response
  try {
    res = await fetchImpl(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  } catch {
    throw new AiError('offline')
  }
  if (res.ok) return (await res.json()) as T
  const err = (await res.json().catch(() => ({}))) as { error?: string }
  if (res.status === 429) throw new AiError('busy')
  if (err.error === 'not_configured') throw new AiError('not_configured')
  if (err.error === 'bad_image') throw new AiError('bad_image')
  throw new AiError('failed')
}

export const readBill = (image: string, f?: typeof fetch) => post<{ reading: BillReading }>('/api/bill', { image }, f).then((r) => r.reading)
export const readQuote = (input: { image?: string; text?: string }, f?: typeof fetch) =>
  post<{ reading: QuoteReading }>('/api/quote', input, f).then((r) => r.reading)

export interface AgentMessage {
  role: 'user' | 'assistant'
  content: string
}
export interface AgentReply {
  answer: string
  steps: AgentStep[]
  stoppedEarly: boolean
}
/** One quiet second try after a busy or failed answer, so the user rarely has to press Ask again. */
export async function askAgent(
  messages: AgentMessage[],
  language: 'en' | 'ur',
  context: string,
  f?: typeof fetch,
  pause: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<AgentReply> {
  try {
    return await post<AgentReply>('/api/agent', { messages, language, context }, f)
  } catch (e) {
    if (!(e instanceof AiError) || (e.code !== 'busy' && e.code !== 'failed')) throw e
    await pause(4000)
    return post<AgentReply>('/api/agent', { messages, language, context }, f)
  }
}

const MAX_EDGE = 1600
/** Shrink a photo to at most 1600 px and re-encode as JPEG (smaller, strips EXIF location). */
export async function photoToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new AiError('bad_image')
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}
