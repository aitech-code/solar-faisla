/*
  Solar generation estimate (pure functions).
  monthlyYield = kWh produced by 1 kWp in each month at the city, from PVGIS,
  which already includes the standard system losses used when it was fetched.
  extraShadingLossPct is the customer's own extra loss (trees, water tanks…).
*/
import { MONTHS_IN_YEAR } from './consumption'
import { roundTo } from './units'

export function assertMonthlyYield(monthlyYield: readonly number[]): void {
  if (monthlyYield.length !== MONTHS_IN_YEAR || monthlyYield.some((v) => !Number.isFinite(v) || v < 0)) {
    throw new RangeError('monthlyYield must be 12 non-negative numbers')
  }
}

export function annualYield(monthlyYield: readonly number[]): number {
  assertMonthlyYield(monthlyYield)
  return roundTo(
    monthlyYield.reduce((a, b) => a + b, 0),
    1,
  )
}

/** Extra shading 0..90 % → multiplier 1.0..0.1. */
export function shadingFactor(extraShadingLossPct: number): number {
  if (!Number.isFinite(extraShadingLossPct) || extraShadingLossPct < 0 || extraShadingLossPct > 90) {
    throw new RangeError('extraShadingLossPct must be between 0 and 90')
  }
  return 1 - extraShadingLossPct / 100
}

export function monthlyGeneration(systemKWp: number, monthlyYield: readonly number[], extraShadingLossPct: number): number[] {
  if (!Number.isFinite(systemKWp) || systemKWp < 0) throw new RangeError('systemKWp must be ≥ 0')
  assertMonthlyYield(monthlyYield)
  const f = shadingFactor(extraShadingLossPct)
  return monthlyYield.map((y) => roundTo(systemKWp * y * f, 1))
}
