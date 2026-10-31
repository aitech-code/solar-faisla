import { createContext, useContext } from 'react'
import { BUILT_IN_REFERENCE, type ReferenceData } from '../lib/referenceData'

export interface ReferenceState extends ReferenceData {
  loading: boolean
}

export const ReferenceContext = createContext<ReferenceState>({ ...BUILT_IN_REFERENCE, loading: false })

/** Current tariff and export rate: from the database if published and valid, otherwise built-in. */
export function useReferenceData(): ReferenceState {
  return useContext(ReferenceContext)
}
