import { describe, expect, it } from 'vitest'
import { clamp, isNonNegativeNumber, roundTo, safeDivide } from './units'

describe('safeDivide', () => {
  it('divides normally', () => {
    expect(safeDivide(10, 4, 0)).toBe(2.5)
  })
  it('returns the fallback instead of dividing by zero', () => {
    expect(safeDivide(10, 0, -1)).toBe(-1)
  })
  it('returns the fallback for NaN or Infinity inputs', () => {
    expect(safeDivide(Number.NaN, 2, 0)).toBe(0)
    expect(safeDivide(1, Number.POSITIVE_INFINITY, 7)).toBe(7)
  })
})

describe('roundTo', () => {
  it('rounds correctly, including the classic 1.005 case', () => {
    expect(roundTo(1.005, 2)).toBe(1.01)
    expect(roundTo(1234.5678, 0)).toBe(1235)
  })
  it('turns non-finite values into 0', () => {
    expect(roundTo(Number.NaN, 2)).toBe(0)
  })
})

describe('clamp', () => {
  it('keeps values inside the range', () => {
    expect(clamp(5, 0, 1)).toBe(1)
    expect(clamp(-5, 0, 1)).toBe(0)
    expect(clamp(0.4, 0, 1)).toBe(0.4)
    expect(clamp(Number.NaN, 0, 1)).toBe(0)
  })
})

describe('isNonNegativeNumber', () => {
  it('accepts valid amounts and rejects invalid ones', () => {
    expect(isNonNegativeNumber(0)).toBe(true)
    expect(isNonNegativeNumber(350.5)).toBe(true)
    expect(isNonNegativeNumber(-1)).toBe(false)
    expect(isNonNegativeNumber('5')).toBe(false)
    expect(isNonNegativeNumber(Number.NaN)).toBe(false)
  })
})
