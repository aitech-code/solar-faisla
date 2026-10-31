/*
  Residential electricity tariff, as DATA with its source.
  Only this record changes when NEPRA issues a new tariff (e.g. the slab-system
  change announced in October 2026); the billing code stays the same.

  Source: S.R.O. 279(I)/2026, Ministry of Energy (Power Division), 12 Feb 2026,
  notifying NEPRA's decision of 11 Feb 2026 (No. NEPRA/R/DG(Trf)/TRF-100/2935-57).
  Table: Annex-A-1, "A-1 General Supply Tariff – Residential", column D
  "GoP applicable variable charges" (PDF page 15). Cross-checked with Annex-C
  (PDF page 20), which lists the same GoP applicable uniform rates.
  Rates EXCLUDE taxes, duties and fuel price adjustment.
*/

export type ResidentialCategory = 'lifeline' | 'protected' | 'unprotected'

export interface Slab {
  /** Upper limit of the slab in units per month; null = no limit. */
  upTo: number | null
  rate: number // Rs per kWh
  fixedPerKW: number // Rs per kW of sanctioned load per month
}

export interface ResidentialTariff {
  id: string
  name: string
  discos: string[]
  effectiveFrom: string
  source: { title: string; reference: string; documentDate: string; location: string }
  verification: { status: 'verified' | 'unverified'; checkedOn: string; method: string }
  lifeline: Slab[]
  protected: Slab[]
  unprotected: Slab[]
  /** Time-of-use applies at or above this sanctioned load (kW). */
  touFromSanctionedKW: number
  tou: { peak: number; offPeak: number; fixedPerKW: number; fixedLoadShare: number }
  /** Applies only where no fixed charge applies (i.e. lifeline). */
  minimumCharge: { single: number; three: number }
}

export const PESCO_RESIDENTIAL_FEB_2026: ResidentialTariff = {
  id: 'xwdisco-a1-2026-02',
  name: 'A-1 Residential (all XWDISCOs and K-Electric)',
  // Annex-A-1 is the "national average uniform" schedule for the XWDISCOs; Annex-C
  // ("GoP Applicable Schedule of Tariff for K-Electric Consumers", page 20) has the
  // same residential rates and fixed charges, so one record covers the whole country.
  discos: ['PESCO', 'TESCO', 'IESCO', 'LESCO', 'GEPCO', 'FESCO', 'MEPCO', 'HESCO', 'SEPCO', 'QESCO', 'HAZECO', 'KE'],
  effectiveFrom: '2026-02-12', // notified "immediately" on 12 Feb 2026
  source: {
    title: 'Ministry of Energy notification of NEPRA decision dated 11 Feb 2026 (rationalization of tariff of XWDISCOs and K-Electric)',
    reference: 'S.R.O. 279(I)/2026',
    documentDate: '2026-02-12',
    location: 'Annex-A-1, A-1 Residential, column D (PDF page 15, XWDISCOs); same rates in Annex-C for K-Electric (page 20)',
  },
  verification: {
    status: 'verified',
    checkedOn: '2026-10-31',
    method: 'Read from the official PDF supplied by the owner; Annex-A-1 cross-checked against Annex-C',
  },
  lifeline: [
    { upTo: 50, rate: 3.95, fixedPerKW: 0 },
    { upTo: 100, rate: 7.74, fixedPerKW: 0 },
  ],
  protected: [
    { upTo: 100, rate: 10.54, fixedPerKW: 200 },
    { upTo: 200, rate: 13.01, fixedPerKW: 300 },
  ],
  unprotected: [
    { upTo: 100, rate: 22.44, fixedPerKW: 275 },
    { upTo: 200, rate: 28.91, fixedPerKW: 300 },
    { upTo: 300, rate: 33.1, fixedPerKW: 350 },
    { upTo: 400, rate: 36.46, fixedPerKW: 400 },
    { upTo: 500, rate: 38.95, fixedPerKW: 500 },
    { upTo: 600, rate: 40.22, fixedPerKW: 675 },
    { upTo: 700, rate: 41.85, fixedPerKW: 675 },
    { upTo: null, rate: 47.2, fixedPerKW: 675 },
  ],
  touFromSanctionedKW: 5,
  // Fixed charges for ToU: on 50% of sanctioned load or MDI, whichever is higher (we use 50% of load).
  tou: { peak: 46.85, offPeak: 34.53, fixedPerKW: 675, fixedLoadShare: 0.5 },
  minimumCharge: { single: 75, three: 150 }, // three-phase figure is faint in the scan
}

/**
 * Export (sell-back) rate under net billing: "national average energy purchase
 * price" (NEPRA Prosumer Regulations 2026, reg 14(1)(b)). No official figure was
 * found; news reports (Dawn and Aaj, 10 Feb 2026) say about Rs 10–11 per unit.
 */
export const EXPORT_RATE_INFO = {
  defaultRate: 10,
  reportedRange: [10, 11] as const,
  verification: 'unverified' as const,
  source: 'Dawn and Aaj News, 10 Feb 2026 (news reports, not an official figure)',
}
