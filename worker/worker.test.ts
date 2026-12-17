import { describe, expect, it, vi } from 'vitest'
import type { ChatFn } from '../src/ai/agent'
import worker, { handleApi, type Env } from './index'

const env: Env = { ASSETS: { fetch: async () => new Response('asset') } }
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`https://app.test${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })
const IMG = 'data:image/jpeg;base64,' + 'A'.repeat(100)

describe('worker', () => {
  it('serves app files for non-API paths', async () => {
    expect(await (await worker.fetch(new Request('https://app.test/calculator'), env)).text()).toBe('asset')
  })
  it('reports when AI is not configured, without crashing', async () => {
    const h = await (await handleApi(new Request('https://app.test/api/health'), env)).json()
    expect(h).toMatchObject({ ok: true, ai: false })
    const r = await handleApi(post('/api/agent', { messages: [{ role: 'user', content: 'hi' }] }), env)
    expect(r.status).toBe(503)
  })
  it('rejects other websites and bad images', async () => {
    const chat = vi.fn<ChatFn>()
    expect((await handleApi(post('/api/bill', { image: IMG }, { origin: 'https://evil.test' }), env, chat)).status).toBe(403)
    expect((await handleApi(post('/api/bill', { image: 'data:text/html;base64,AAA' }), env, chat)).status).toBe(400)
    expect(chat).not.toHaveBeenCalled()
  })
  it('reads a bill through the model and returns checked values', async () => {
    const chat = vi.fn<ChatFn>().mockResolvedValue({
      message: { role: 'assistant', content: JSON.stringify({ isElectricityBill: true, history: [{ month: 'Jan', units: 180 }, { month: 'Feb', units: 170 }], sanctionedLoadKW: 3, phase: 'single' }) },
    })
    const res = await handleApi(post('/api/bill', { image: IMG }, { origin: 'https://app.test' }), env, chat)
    const body = (await res.json()) as { reading: { months: (number | null)[]; phase: string } }
    expect(body.reading.months.slice(0, 3)).toEqual([180, 170, null])
    expect(body.reading.phase).toBe('single')
    const sent = chat.mock.calls[0][0]
    expect(sent.response_format).toEqual({ type: 'json_object' })
    expect(JSON.stringify(sent.messages)).toContain(IMG)
  })
  it('runs the agent and maps rate limits to a friendly message', async () => {
    const ok = vi.fn<ChatFn>().mockResolvedValue({ message: { role: 'assistant', content: 'Hello' } })
    const r = (await (await handleApi(post('/api/agent', { messages: [{ role: 'user', content: 'hi' }], language: 'en' }), env, ok)).json()) as { answer: string }
    expect(r.answer).toBe('Hello')
    const { GroqError } = await import('../src/ai/groq')
    const busy = vi.fn<ChatFn>().mockRejectedValue(new GroqError('rate', 429))
    expect((await handleApi(post('/api/agent', { messages: [{ role: 'user', content: 'hi' }] }), env, busy)).status).toBe(429)
  })
})
