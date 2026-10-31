import { describe, expect, it, vi } from 'vitest'
import { EMPTY_FEEDBACK, buildFeedbackPayload, sendFeedback, validateFeedback } from './feedback'

const ctx = { accessKey: 'k', language: 'ur', city: 'Lahore', appVersion: '1.3' }

describe('feedback', () => {
  it('requires a 1–5 rating and limits text length', () => {
    expect(validateFeedback(EMPTY_FEEDBACK)).toEqual(['rating'])
    expect(validateFeedback({ ...EMPTY_FEEDBACK, rating: 4 })).toEqual([])
    expect(validateFeedback({ ...EMPTY_FEEDBACK, rating: 4, improve: 'x'.repeat(1501) })).toEqual(['improve_long'])
  })

  it('builds a readable email with no hidden personal data', () => {
    const p = buildFeedbackPayload({ ...EMPTY_FEEDBACK, rating: 5, use: 'compare_quotes', wouldPay: 'yes', improve: ' More cities ' }, ctx)
    expect(p.subject).toBe('Solar Faisla feedback: 5/5 (would pay for review)')
    expect(p['Used it for']).toBe('Comparing installer quotations')
    expect(p['What to improve']).toBe('More cities')
    expect(p.Name).toBe('(not given)')
    expect(p.botcheck).toBe(false)
    expect(JSON.stringify(p)).not.toMatch(/@/) // no email address anywhere in what the app sends
  })

  it('does not send when no access key is set, and reports failures', async () => {
    const p = buildFeedbackPayload({ ...EMPTY_FEEDBACK, rating: 3 }, { ...ctx, accessKey: '' })
    const f = vi.fn()
    expect(await sendFeedback(p, f)).toBe('not_configured')
    expect(f).not.toHaveBeenCalled()
    const ok = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }))
    expect(await sendFeedback({ ...p, access_key: 'k' }, ok)).toBe('sent')
    const bad = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: false }), { status: 400 }))
    expect(await sendFeedback({ ...p, access_key: 'k' }, bad)).toBe('failed')
    const offline = vi.fn().mockRejectedValue(new TypeError('offline'))
    expect(await sendFeedback({ ...p, access_key: 'k' }, offline)).toBe('failed')
  })
})
