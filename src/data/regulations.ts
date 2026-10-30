/*
  Regulatory rules used by the calculator, as DATA (not hard-coded logic).
  Phase 7 moves these records into the database (table regulatory_rules) and
  adds an admin screen; until then this file is the single source.

  Every value below was checked against the notified text supplied by the owner:
  "National Electric Power Regulatory Authority (Prosumer) Regulations, 2026",
  notified 9 February 2026 (file: NEPRA Prosumer Regulations SRO 251(I)/2026).
  The regulation number for each value is given next to it.
*/

export type BillingRegime = 'net_billing' | 'legacy_net_metering' | 'no_export'
export type ConnectionPhase = 'single' | 'three'

export interface RegulatoryRule {
  id: string
  name: string
  regime: BillingRegime
  effectiveFrom: string // ISO date
  source: { title: string; documentDate: string; reference: string }
  /** Connection types that may apply to become a prosumer. */
  eligiblePhases: ConnectionPhase[]
  minSystemKW: number
  maxSystemKW: number
  /** System kW may not exceed sanctioned load × this factor. */
  maxSystemVsSanctionedLoad: number
  transformerCapPct: number
  loadFlowStudyFromKW: number
  agreementYears: number
  /** How exported units are paid. The Rs/kWh figure is NOT in the regulations. */
  exportRateBasis: 'national_average_energy_purchase_price'
  exportRatePkrPerKWh: number | null
  verification: { status: 'verified' | 'unverified'; checkedOn: string; method: string }
}

export const NEPRA_PROSUMER_2026: RegulatoryRule = {
  id: 'nepra-prosumer-2026',
  name: 'NEPRA (Prosumer) Regulations, 2026',
  regime: 'net_billing',
  effectiveFrom: '2026-02-09', // reg 1(2): "shall come into force at once"
  source: {
    title: 'National Electric Power Regulatory Authority (Prosumer) Regulations, 2026',
    documentDate: '2026-02-09',
    reference: 'S.R.O. 251(I)/2026',
  },
  eligiblePhases: ['three'], // reg 2(1)(v): applicant is a 3-phase 400 V or 11 kV consumer
  minSystemKW: 1, // Schedule-I recital B: 1 kW to 1 MW
  maxSystemKW: 1000, // reg 2(1)(ix): DG facility up to 1 MW
  maxSystemVsSanctionedLoad: 1, // reg 3(2): capacity shall not exceed sanctioned load
  transformerCapPct: 80, // reg 3(5) proviso
  loadFlowStudyFromKW: 250, // reg 3(3)
  agreementYears: 5, // reg 7(1)
  exportRateBasis: 'national_average_energy_purchase_price', // reg 14(1)(b)
  exportRatePkrPerKWh: null, // not stated in the regulations; NEPRA may revise it (reg 14(3))
  verification: {
    status: 'verified',
    checkedOn: '2026-10-30',
    method: 'Read against the notified text provided by the owner',
  },
}
