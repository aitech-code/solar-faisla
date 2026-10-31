/*
  Monthly electricity bill BEFORE taxes and fuel adjustment (pure functions).

  Rules (S.R.O. 279(I)/2026, Annex-A-1 and its notes):
  - Sanctioned load ≥ 5 kW: time-of-use (peak / off-peak); fixed charge on 50% of load.
  - Protected (≤ 200 units): benefit of ONE previous slab — 150 units = 100 at the
    first rate + 50 at the second.
  - Unprotected and lifeline: no slab benefit — all units at the rate of the slab reached.
  - Fixed charges: Rs/kW of sanctioned load, by the slab reached.
  - Minimum monthly charge only where no fixed charge applies (lifeline).
  The "all units at one rate" reading for unprotected consumers follows the note
  "only protected residential consumers will be given the benefit of one previous slab".
  Users can check it against their own bill (calibration).

  Taxes, duties and the fuel price adjustment are not in the tariff. They are
  handled by a calibration factor taken from the user's own bill.
*/
import type { ConnectionPhase } from '../data/regulations'
import type { ResidentialCategory, ResidentialTariff, Slab } from '../data/tariffs'
import { roundTo } from './units'

export interface BillingOptions {
  category: ResidentialCategory
  sanctionedLoadKW: number
  phase: ConnectionPhase
  /** Share of units used in peak hours (only for time-of-use), 0..1. */
  peakShare: number
  /** Time-of-use only: exact peak units, overriding peakShare (used for units bought with solar). */
  peakUnits?: number
}

export interface BaseBill {
  energyRs: number
  fixedRs: number
  totalRs: number
  /** Which schedule was actually used this month. */
  appliedCategory: ResidentialCategory | 'tou'
  /** Units exceeded the chosen category's limit, so unprotected rates were used. */
  exceededCategory: boolean
}

function findSlab(slabs: Slab[], units: number): Slab | null {
  return slabs.find((s) => s.upTo === null || units <= s.upTo) ?? null
}

export function baseMonthlyBill(unitsIn: number, opts: BillingOptions, tariff: ResidentialTariff): BaseBill {
  if (!Number.isFinite(unitsIn) || unitsIn < 0) throw new RangeError('units must be ≥ 0')
  if (!Number.isFinite(opts.sanctionedLoadKW) || opts.sanctionedLoadKW <= 0) throw new RangeError('sanctionedLoadKW must be > 0')
  if (!(opts.peakShare >= 0 && opts.peakShare <= 1)) throw new RangeError('peakShare must be 0..1')
  const units = unitsIn
  const load = opts.sanctionedLoadKW
  const done = (energy: number, fixed: number, applied: BaseBill['appliedCategory'], exceeded = false, minimum = 0): BaseBill => {
    const e = roundTo(energy, 2)
    const f = roundTo(fixed, 2)
    return { energyRs: e, fixedRs: f, totalRs: roundTo(Math.max(e + f, minimum), 2), appliedCategory: applied, exceededCategory: exceeded }
  }

  if (load >= tariff.touFromSanctionedKW) {
    const peak = opts.peakUnits !== undefined ? Math.min(Math.max(opts.peakUnits, 0), units) : units * opts.peakShare
    const energy = peak * tariff.tou.peak + (units - peak) * tariff.tou.offPeak
    return done(energy, tariff.tou.fixedPerKW * tariff.tou.fixedLoadShare * load, 'tou')
  }

  if (opts.category === 'lifeline') {
    const slab = findSlab(tariff.lifeline, units)
    if (slab) {
      const minimum = opts.phase === 'three' ? tariff.minimumCharge.three : tariff.minimumCharge.single
      return done(units * slab.rate, 0, 'lifeline', false, minimum)
    }
  }

  if (opts.category === 'protected') {
    const [first, second] = tariff.protected
    if (first && units <= (first.upTo ?? Infinity)) return done(units * first.rate, first.fixedPerKW * load, 'protected')
    if (first && second && units <= (second.upTo ?? Infinity)) {
      const firstUnits = first.upTo ?? 0
      return done(firstUnits * first.rate + (units - firstUnits) * second.rate, second.fixedPerKW * load, 'protected')
    }
  }

  const slab = findSlab(tariff.unprotected, units)
  if (!slab) throw new Error('tariff has no slab for these units')
  return done(units * slab.rate, slab.fixedPerKW * load, 'unprotected', opts.category !== 'unprotected')
}

/**
 * Calibration: your real bill ÷ the tariff-only bill for the same month.
 * The factor covers GST, electricity duty, fuel adjustment, TV fee etc.
 * A factor below 1 or above 2.5 almost certainly means a typing mistake.
 */
export const CALIBRATION_LIMITS = { min: 1, max: 2.5 } as const

export type Calibration = { ok: true; factor: number } | { ok: false; reason: 'out_of_range' | 'zero_base' }

export function calibrationFactor(billUnits: number, billTotalRs: number, opts: BillingOptions, tariff: ResidentialTariff): Calibration {
  const base = baseMonthlyBill(billUnits, opts, tariff).totalRs
  if (base <= 0) return { ok: false, reason: 'zero_base' }
  const factor = roundTo(billTotalRs / base, 3)
  if (factor < CALIBRATION_LIMITS.min || factor > CALIBRATION_LIMITS.max) return { ok: false, reason: 'out_of_range' }
  return { ok: true, factor }
}
