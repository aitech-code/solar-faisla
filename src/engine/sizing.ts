/*
  Preliminary system sizing (pure functions).

  1. ideal kWp   = annual kWh × target% ÷ (annual yield per kWp × shading factor)
  2. panels      = ideal kWp ÷ panel size, rounded UP to whole panels
  3. limits      = sanctioned load (NEPRA reg 3(2), for net billing) and roof space,
                   each rounded DOWN to whole panels
  4. panel count = the smallest of the three; the "limitedBy" field says which won.

  This is a first estimate to compare quotations against, not a design.
*/
import type { ConnectionPhase, RegulatoryRule } from '../data/regulations'
import { annualYield, monthlyGeneration, shadingFactor } from './generation'
import { roundTo } from './units'

export interface SizingInput {
  annualKWh: number
  /** 12 values, kWh per kWp, January..December (from PVGIS). */
  monthlyYield: readonly number[]
  extraShadingLossPct: number
  /** How much of the year's units the system should produce, e.g. 100. */
  targetCoveragePct: number
  panelWatt: number
  sanctionedLoadKW: number | null
  connectionPhase: ConnectionPhase | null
  roofAreaSqFt: number | null
  /** Assumption: roof area needed per kWp, including walking/row spacing. */
  sqFtPerKWp: number
  rule: RegulatoryRule
}

export type LimitedBy = 'consumption' | 'sanctioned_load' | 'roof'

export type EligibilityIssue = 'single_phase' | 'phase_unknown' | 'below_minimum' | 'sanctioned_load_unknown'

export interface SizingResult {
  idealKWp: number
  idealPanels: number
  panelCount: number
  systemKWp: number
  limitedBy: LimitedBy
  maxPanelsByLoad: number | null
  maxPanelsByRoof: number | null
  roofNeededSqFt: number
  monthlyGenerationKWh: number[]
  annualGenerationKWh: number
  /** Annual generation ÷ annual use, in % (0 if no use). */
  coveragePct: number
  netBilling: { eligible: boolean; issues: EligibilityIssue[] }
}

const EPS = 1e-9

function requirePositive(name: string, v: number) {
  if (!Number.isFinite(v) || v <= 0) throw new RangeError(`${name} must be > 0`)
}

export function sizeSystem(input: SizingInput): SizingResult {
  requirePositive('annualKWh', input.annualKWh)
  requirePositive('panelWatt', input.panelWatt)
  requirePositive('sqFtPerKWp', input.sqFtPerKWp)
  if (!Number.isFinite(input.targetCoveragePct) || input.targetCoveragePct <= 0 || input.targetCoveragePct > 150) {
    throw new RangeError('targetCoveragePct must be in (0, 150]')
  }
  if (input.sanctionedLoadKW !== null) requirePositive('sanctionedLoadKW', input.sanctionedLoadKW)
  if (input.roofAreaSqFt !== null) requirePositive('roofAreaSqFt', input.roofAreaSqFt)

  const yieldPerKWp = annualYield(input.monthlyYield) * shadingFactor(input.extraShadingLossPct)
  requirePositive('effective yield', yieldPerKWp)

  const panelKW = input.panelWatt / 1000
  const idealKWp = (input.annualKWh * input.targetCoveragePct) / 100 / yieldPerKWp
  const idealPanels = Math.max(1, Math.ceil(idealKWp / panelKW - EPS))

  // Net billing applies only to eligible connections, so only then does the sanctioned-load cap apply.
  const phaseEligible = input.connectionPhase !== null && input.rule.eligiblePhases.includes(input.connectionPhase)
  const maxPanelsByLoad =
    phaseEligible && input.sanctionedLoadKW !== null
      ? Math.floor((input.sanctionedLoadKW * input.rule.maxSystemVsSanctionedLoad) / panelKW + EPS)
      : null
  const maxPanelsByRoof =
    input.roofAreaSqFt !== null ? Math.floor(input.roofAreaSqFt / input.sqFtPerKWp / panelKW + EPS) : null

  let panelCount = idealPanels
  let limitedBy: LimitedBy = 'consumption'
  if (maxPanelsByLoad !== null && maxPanelsByLoad < panelCount) {
    panelCount = maxPanelsByLoad
    limitedBy = 'sanctioned_load'
  }
  if (maxPanelsByRoof !== null && maxPanelsByRoof < panelCount) {
    panelCount = maxPanelsByRoof
    limitedBy = 'roof'
  }

  const systemKWp = roundTo(panelCount * panelKW, 3)
  const monthlyGenerationKWh = monthlyGeneration(systemKWp, input.monthlyYield, input.extraShadingLossPct)
  const annualGenerationKWh = roundTo(
    monthlyGenerationKWh.reduce((a, b) => a + b, 0),
    1,
  )

  const issues: EligibilityIssue[] = []
  if (input.connectionPhase === null) issues.push('phase_unknown')
  else if (!phaseEligible) issues.push('single_phase')
  if (phaseEligible && input.sanctionedLoadKW === null) issues.push('sanctioned_load_unknown')
  if (systemKWp < input.rule.minSystemKW) issues.push('below_minimum')

  return {
    idealKWp: roundTo(idealKWp, 2),
    idealPanels,
    panelCount,
    systemKWp,
    limitedBy,
    maxPanelsByLoad,
    maxPanelsByRoof,
    roofNeededSqFt: Math.ceil(systemKWp * input.sqFtPerKWp - EPS),
    monthlyGenerationKWh,
    annualGenerationKWh,
    coveragePct: roundTo((annualGenerationKWh / input.annualKWh) * 100, 1),
    netBilling: { eligible: issues.length === 0, issues },
  }
}
