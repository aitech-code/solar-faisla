import { describe, expect, it, vi } from 'vitest'
import { parseJsonObject, runAgent, type ChatFn } from './agent'
import { normalizeBillReading } from './billExtract'
import { KNOWLEDGE, searchKnowledge } from './knowledge'
import { normalizeQuoteReading } from './quoteExtract'
import { executeTool } from './tools'

const DEMO = [180, 170, 220, 320, 480, 620, 700, 680, 520, 330, 200, 190]

describe('Bill Reader normalisation', () => {
  it('maps a 12-month history table to January..December', () => {
    const r = normalizeBillReading({
      isElectricityBill: true,
      company: 'PESCO',
      billMonth: '2026-11',
      history: [
        { month: 'Dec', year: 2025, units: 190 }, { month: 'Jan', year: 2026, units: '180' }, { month: 'Feb', year: 2026, units: 170 },
        { month: 'Mar', year: 2026, units: 220 }, { month: 'Apr', year: 2026, units: 320 }, { month: 'May', year: 2026, units: 480 },
        { month: 'Jun', year: 2026, units: 620 }, { month: 'Jul', year: 2026, units: 700 }, { month: 'Aug', year: 2026, units: '680' },
        { month: 'Sep', year: 2026, units: 520 }, { month: 'Oct', year: 2026, units: 330 }, { month: 'Nov', year: 2026, units: 200 },
      ],
      sanctionedLoadKW: 5,
      phase: 'three',
    })
    expect(r.ok).toBe(true)
    expect(r.months).toEqual(DEMO)
    expect(r.knownMonths).toBe(12)
    expect(r.sanctionedLoadKW).toBe(5)
    expect(r.phase).toBe('three')
    expect(r.warnings).toEqual([])
  })

  it('keeps the most recent year when a month repeats, and drops impossible values', () => {
    const r = normalizeBillReading({
      history: [
        { month: 'Nov', year: 2025, units: 150 },
        { month: 'Nov', year: 2026, units: 200 },
        { month: 'Oct', units: -5 },
        { month: 'Sept', units: 300.5 },
        { month: 'Xyz', units: 10 },
      ],
      sanctionedLoadKW: 9999,
    })
    expect(r.months[10]).toBe(200)
    expect(r.months[9]).toBeNull()
    expect(r.months[8]).toBeNull()
    expect(r.sanctionedLoadKW).toBeNull()
    expect(r.warnings).toEqual(expect.arrayContaining(['duplicate_month', 'value_dropped', 'few_months', 'load_dropped']))
  })

  it('refuses a photo that is not a bill, and garbage input', () => {
    expect(normalizeBillReading({ isElectricityBill: false, history: [{ month: 'Jan', units: 100 }] }).ok).toBe(false)
    expect(normalizeBillReading(null).ok).toBe(false)
    expect(normalizeBillReading('text').warnings).toContain('no_history')
  })
})

describe('Quote Reader normalisation', () => {
  it('fills the quote form and keeps text out of numeric fields', () => {
    const r = normalizeQuoteReading(
      {
        isSolarQuotation: true,
        grandTotalRs: '700,000',
        panel: { brand: 'Brand P', watt: 555, qty: 9, amountRs: 'call 0300-1234567', productWarrantyYears: '12–15' },
        inverter: { brand: 'Brand I', kW: 6, phase: 'single', warrantyYears: '5' },
        battery: { included: false },
        advancePct: 70,
        netBillingMentioned: true,
        netBillingPaperworkIncluded: null,
      },
      'q1',
      'Installer X',
    )
    expect(r.ok).toBe(true)
    expect(r.quote.grandTotal).toBe('700000')
    expect(r.quote.panelWatt).toBe('555')
    expect(r.quote.panelAmount).toBe('') // a phone number never lands in an amount
    expect(r.quote.panelProductWarranty).toBe('12-15')
    expect(r.quote.inverterPhase).toBe('single')
    expect(r.quote.netBillingPaperworkIncluded).toBe('unknown')
    expect(r.quote.label).toBe('Installer X')
  })
  it('rejects non-quotations', () => {
    expect(normalizeQuoteReading({ isSolarQuotation: false, grandTotalRs: 5000 }, 'q', '').ok).toBe(false)
    expect(normalizeQuoteReading({}, 'q', '').ok).toBe(false)
  })
})

describe('Rules knowledge base', () => {
  it('every entry has an official or labelled source', () => {
    for (const e of KNOWLEDGE) expect(e.source.length).toBeGreaterThan(10)
  })
  it('finds the right rule for common questions', () => {
    expect(searchKnowledge('Can I get net metering on single phase?')[0].id).toBe('nepra-eligibility-phase')
    expect(searchKnowledge('my system is bigger than sanctioned load')[0].id).toBe('nepra-size-limit')
    expect(searchKnowledge('what rate per unit is paid when I sell to the grid').map((e) => e.id)).toContain('nepra-billing')
    expect(searchKnowledge('zzzz qqqq')).toEqual([])
  })
})

describe('Agent tools use the tested engine', () => {
  it('size_system matches the calculator (Lahore, demo units, 5 kW three-phase)', () => {
    const r = executeTool('size_system', { monthly_units: DEMO, city_id: 'lahore', phase: 'three', sanctioned_load_kw: 5 }) as Record<string, unknown>
    expect(r.ok).toBe(true)
    expect(r.system_kwp).toBe(3.3)
    expect(r.panels).toBe(6)
    expect(r.net_billing_eligible).toBe(true)
  })
  it('estimate_savings refuses export payment above the sanctioned load', () => {
    const r = executeTool('estimate_savings', { monthly_units: DEMO, city_id: 'lahore', phase: 'three', sanctioned_load_kw: 5, system_kwp: 5.8, cost_rs: 640000 }) as Record<string, unknown>
    expect(r.regime).toBe('no_export')
    expect(String(r.regime_reason)).toContain('3(2)')
    expect(Number(r.year1_savings_rs)).toBeGreaterThan(0)
  })
  it('check_quote flags a system above the sanctioned load', () => {
    const r = executeTool('check_quote', {
      quote: { grandTotalRs: 640000, panel: { brand: 'Q', watt: 580, qty: 10 }, inverter: { brand: 'J', kW: 5 } },
      phase: 'three',
      sanctioned_load_kw: 5,
    }) as { findings: { code: string; text: string }[] }
    const f = r.findings.find((x) => x.code === 'above_sanctioned_load')
    expect(f?.text).toContain('3(2)')
  })
  it('bad inputs give a clear tool error instead of crashing', () => {
    expect(executeTool('size_system', { monthly_units: [1, 2], city_id: 'lahore' })).toMatchObject({ ok: false })
    expect(executeTool('size_system', { monthly_units: DEMO, city_id: 'atlantis' })).toMatchObject({ ok: false })
    expect(executeTool('nope', {})).toMatchObject({ ok: false })
  })
})

describe('Agent loop', () => {
  it('calls tools, feeds results back, and returns the final answer with steps', async () => {
    const chat = vi.fn<ChatFn>()
      .mockResolvedValueOnce({
        message: {
          role: 'assistant',
          content: null,
          tool_calls: [
            { id: 'c1', type: 'function', function: { name: 'size_system', arguments: JSON.stringify({ monthly_units: DEMO, city_id: 'lahore', phase: 'three', sanctioned_load_kw: 5 }) } },
            { id: 'c2', type: 'function', function: { name: 'lookup_rules', arguments: '{"query":"sanctioned load limit"}' } },
          ],
        },
      })
      .mockResolvedValueOnce({ message: { role: 'assistant', content: '<think>plan</think>You need about 3.3 kWp (NEPRA reg 3(2)).' } })
    const r = await runAgent({ chat, history: [{ role: 'user', content: 'What size do I need?' }], language: 'en', context: '' })
    expect(r.answer).toBe('You need about 3.3 kWp (NEPRA reg 3(2)).')
    expect(r.steps.map((s) => s.tool)).toEqual(['size_system', 'lookup_rules'])
    const second = chat.mock.calls[1][0].messages
    expect(second.filter((m) => m.role === 'tool')).toHaveLength(2)
    expect(String(second.find((m) => m.role === 'tool')?.content)).toContain('"system_kwp":3.3')
  })
  it('stops after the step limit and asks for a final answer without tools', async () => {
    const loop = { message: { role: 'assistant' as const, content: null, tool_calls: [{ id: 'x', type: 'function' as const, function: { name: 'list_cities', arguments: '{}' } }] } }
    const chat = vi.fn<ChatFn>().mockResolvedValue(loop)
    chat.mockResolvedValueOnce(loop).mockResolvedValueOnce(loop)
    const final = { message: { role: 'assistant' as const, content: 'Done.' } }
    chat.mockImplementation(async (req) => (req.tool_choice === 'none' ? final : loop))
    const r = await runAgent({ chat, history: [{ role: 'user', content: 'hi' }], language: 'ur', context: '', maxSteps: 2 })
    expect(r.stoppedEarly).toBe(true)
    expect(r.answer).toBe('Done.')
    expect(r.steps).toHaveLength(2)
  })
  it('parses JSON replies with stray text', () => {
    expect(parseJsonObject('Here: ```json {"a":1} ```')).toEqual({ a: 1 })
    expect(parseJsonObject('no json')).toBeNull()
  })
})

import { groqChat, retryAfterSeconds } from './groq'

describe('Groq busy retry', () => {
  it('reads the wait time from header or body', () => {
    expect(retryAfterSeconds('7', '')).toBe(7)
    expect(retryAfterSeconds(null, 'Please try again in 2.5s.')).toBe(2.5)
    expect(retryAfterSeconds(null, 'Please try again in 1m3s.')).toBe(63)
    expect(retryAfterSeconds(null, 'try again in 450ms')).toBe(0.45)
    expect(retryAfterSeconds(null, 'nothing')).toBeNull()
  })

  const ok = () => new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'hi' } }] }), { status: 200 })
  const busy = (after: string) => new Response('rate limit', { status: 429, headers: { 'retry-after': after } })

  it('waits and retries a 429, then succeeds', async () => {
    const answers = [busy('3'), ok()]
    const waits: number[] = []
    const chat = groqChat('k', 'm', (async () => answers.shift()!) as unknown as typeof fetch, async (ms) => { waits.push(ms) })
    const r = await chat({ messages: [] })
    expect(r.message.content).toBe('hi')
    expect(waits).toEqual([3000])
  })

  it('gives up when the wait is too long', async () => {
    const waits: number[] = []
    const chat = groqChat('k', 'm', (async () => busy('3600')) as unknown as typeof fetch, async (ms) => { waits.push(ms) })
    await expect(chat({ messages: [] })).rejects.toMatchObject({ status: 429 })
    expect(waits).toEqual([])
  })
})

describe('Groq backup models', () => {
  const ok = (content: string) => new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content } }] }), { status: 200 })
  it('uses the next model when the first is busy', async () => {
    const used: string[] = []
    const f = (async (_u: string, init: RequestInit) => {
      const m = JSON.parse(init.body as string).model as string
      used.push(m)
      return m === 'a' ? new Response('busy', { status: 429, headers: { 'retry-after': '20' } }) : ok('from b')
    }) as unknown as typeof fetch
    const r = await groqChat('k', ['a', 'b'], f, async () => {})({ messages: [] })
    expect(r.message.content).toBe('from b')
    expect(used).toEqual(['a', 'b'])
  })
  it('retries a broken tool call once', async () => {
    const answers = [new Response('{"error":{"code":"tool_use_failed"}}', { status: 400 }), ok('fixed')]
    const r = await groqChat('k', 'a', (async () => answers.shift()!) as unknown as typeof fetch, async () => {})({ messages: [] })
    expect(r.message.content).toBe('fixed')
  })
  it('does not retry a wrong key', async () => {
    let calls = 0
    const f = (async () => { calls++; return new Response('bad key', { status: 401 }) }) as unknown as typeof fetch
    await expect(groqChat('k', ['a', 'b'], f, async () => {})({ messages: [] })).rejects.toMatchObject({ status: 401 })
    expect(calls).toBe(1)
  })
})
