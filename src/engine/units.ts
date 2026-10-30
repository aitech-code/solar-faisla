/*
  Safe number helpers used by every calculation in Solar Faisla.
  Rule: calculations never produce NaN, Infinity or a crash from
  dividing by zero — they return a clearly chosen fallback instead.
*/

/** a ÷ b, or `fallback` when b is 0 or either value is not a finite number. */
export function safeDivide(a: number, b: number, fallback: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) return fallback
  const result = a / b
  return Number.isFinite(result) ? result : fallback
}

/** Round to a number of decimal places, avoiding floating-point surprises like 1.005 → 1.00. */
export function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0
  const factor = 10 ** decimals
  return Math.round((value + Number.EPSILON) * factor) / factor
}

/** Clamp a value into [min, max]. Non-finite values become `min`. */
export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

/** True for finite numbers ≥ 0 (valid kWh, kW, PKR amounts). */
export function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}
