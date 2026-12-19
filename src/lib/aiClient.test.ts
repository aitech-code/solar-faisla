import { describe, expect, it, vi } from 'vitest'
import { AiError, askAgent, readBill } from './aiClient'

const res = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

describe('aiClient', () => {
  it('returns the reading on success', async () => {
    const f = vi.fn().mockResolvedValue(res(200, { reading: { ok: true, months: [] } }))
    expect(await readBill('data:image/jpeg;base64,AA', f)).toEqual({ ok: true, months: [] })
    expect(f.mock.calls[0][0]).toBe('/api/bill')
  })
  it('turns server errors into friendly codes', async () => {
    const codeOf = async (p: Promise<unknown>) => p.then(() => 'none', (e: AiError) => e.code)
    expect(await codeOf(askAgent([{ role: 'user', content: 'hi' }], 'en', '', vi.fn().mockResolvedValue(res(429, { error: 'busy' }))))).toBe('busy')
    expect(await codeOf(askAgent([], 'en', '', vi.fn().mockResolvedValue(res(503, { error: 'not_configured' }))))).toBe('not_configured')
    expect(await codeOf(readBill('x', vi.fn().mockRejectedValue(new TypeError('net'))))).toBe('offline')
    expect(await codeOf(readBill('x', vi.fn().mockResolvedValue(res(500, {}))))).toBe('failed')
  })
})

describe('askAgent second try', () => {
  it('tries once more after busy', async () => {
    const answers = [new Response('{"error":"busy"}', { status: 429 }), new Response(JSON.stringify({ answer: 'ok', steps: [], stoppedEarly: false }), { status: 200 })]
    const { askAgent } = await import('./aiClient')
    const r = await askAgent([{ role: 'user', content: 'hi' }], 'en', '', (async () => answers.shift()!) as unknown as typeof fetch, async () => {})
    expect(r.answer).toBe('ok')
  })
})
