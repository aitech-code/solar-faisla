/*
  Monthly energy balance (pure functions) — ARCHITECTURE.md §6.3.

  For each month:
    dayLoad   = load × daytimeShare,  nightLoad = load − dayLoad
    selfUse   = min(generation, dayLoad)               solar used directly
    surplus   = generation − selfUse
    charge    = min(surplus, usableKWh × days, nightLoad ÷ efficiency)
    discharge = charge × efficiency                    battery used at night
    export    = surplus − charge                       sent to the grid (or wasted)
    import    = load − selfUse − discharge             bought from PESCO
  Invariants (tested): selfUse + discharge + import = load
                       selfUse + charge + export     = generation
  Limits: a month is treated as an average day repeated; cloudy days and
  hour-by-hour patterns are not modelled. Shown to the user.
*/
import { MONTHS_IN_YEAR } from './consumption'

export const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

export interface BalanceSettings {
  daytimeShare: number // 0..1
  batteryUsableKWh: number // 0 = no battery
  batteryEfficiency: number // round trip, 0..1
}

export interface MonthBalance {
  load: number
  generation: number
  selfUse: number
  charge: number
  discharge: number
  export: number
  import: number
}

export function monthlyBalance(load: readonly number[], generation: readonly number[], s: BalanceSettings): MonthBalance[] {
  if (load.length !== MONTHS_IN_YEAR || generation.length !== MONTHS_IN_YEAR) throw new RangeError('need 12 months')
  if (!(s.daytimeShare >= 0 && s.daytimeShare <= 1)) throw new RangeError('daytimeShare must be 0..1')
  if (!(s.batteryUsableKWh >= 0)) throw new RangeError('batteryUsableKWh must be ≥ 0')
  if (!(s.batteryEfficiency > 0 && s.batteryEfficiency <= 1)) throw new RangeError('batteryEfficiency must be in (0, 1]')

  return load.map((l, i) => {
    const g = generation[i]
    if (!(l >= 0) || !(g >= 0)) throw new RangeError('load and generation must be ≥ 0')
    const dayLoad = l * s.daytimeShare
    const nightLoad = l - dayLoad
    const selfUse = Math.min(g, dayLoad)
    const surplus = g - selfUse
    const charge = Math.min(surplus, s.batteryUsableKWh * DAYS_IN_MONTH[i], nightLoad / s.batteryEfficiency)
    const discharge = charge * s.batteryEfficiency
    return {
      load: l,
      generation: g,
      selfUse,
      charge,
      discharge,
      export: surplus - charge,
      import: Math.max(0, l - selfUse - discharge),
    }
  })
}
