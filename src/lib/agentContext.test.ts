import { describe, expect, it } from 'vitest'
import { emptyQuote } from '../engine/quotes'
import { DEFAULT_FORM } from './calculatorForm'
import { buildAgentContext } from './agentContext'

describe('buildAgentContext', () => {
  it('passes numbers and choices but never quotation labels', () => {
    const form = { ...DEFAULT_FORM, cityId: 'lahore', phase: 'three' as const, sanctionedLoadKW: '5', months: ['180', '', ...Array(10).fill('200')] }
    const q = { ...emptyQuote('q1', 'Ali Solar 0300-1234567'), grandTotal: '640000', panelWatt: '580', panelQty: '10', advancePct: '70' }
    const c = buildAgentContext(form, [q])
    expect(c).toContain('city_id: lahore')
    expect(c).toContain('180, null, 200')
    expect(c).toContain('quotation 1: total Rs 640000; 10 x 580 W panels; advance 70%')
    expect(c).not.toContain('Ali')
    expect(c).not.toContain('0300')
  })
})
