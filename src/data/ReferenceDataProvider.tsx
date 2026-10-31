import { useEffect, useState, type ReactNode } from 'react'
import { BUILT_IN_REFERENCE, loadReferenceData, todayIso } from '../lib/referenceData'
import { readSupabaseConfig } from '../lib/supabaseConfig'
import { ReferenceContext, type ReferenceState } from './referenceContext'

const config = readSupabaseConfig(import.meta.env)

/** Starts with the built-in verified data, then swaps in published database data if it is valid. */
export function ReferenceDataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ReferenceState>({ ...BUILT_IN_REFERENCE, loading: config.status === 'ok' })
  useEffect(() => {
    if (config.status !== 'ok') return
    let cancelled = false
    loadReferenceData(config, todayIso()).then((data) => {
      if (!cancelled) setState({ ...data, loading: false })
    })
    return () => {
      cancelled = true
    }
  }, [])
  return <ReferenceContext.Provider value={state}>{children}</ReferenceContext.Provider>
}
