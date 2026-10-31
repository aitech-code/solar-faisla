import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'

interface RuleRow {
  id: string
  name: string
  status: string
  effective_from: string
  export_rate_pkr_per_kwh: number | string | null
  source_title: string | null
  source_document_date: string | null
  verification_status: 'verified' | 'unverified'
}

/*
  Export (sell-back) rate for net billing. The regulations define it as the
  "national average energy purchase price" but give no figure; when NEPRA or
  PESCO publishes one, enter it here with its source.
*/
export function ExportRatePanel({ client }: { client: SupabaseClient }) {
  const [rule, setRule] = useState<RuleRow | null | undefined>(undefined)
  const [rate, setRate] = useState('')
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const [reloadKey, setReloadKey] = useState(0)
  const load = () => setReloadKey((k) => k + 1)
  useEffect(() => {
    let active = true
    client
      .from('regulatory_rules')
      .select('*')
      .eq('regime', 'net_billing')
      .eq('status', 'published')
      .order('effective_from', { ascending: false })
      .limit(1)
      .then(({ data, error }) => {
        if (!active) return
        if (error) return setMessage({ ok: false, text: error.message })
        const r = (data?.[0] as RuleRow | undefined) ?? null
        setRule(r)
        setRate(r?.export_rate_pkr_per_kwh == null ? '' : String(r.export_rate_pkr_per_kwh))
      })
    return () => {
      active = false
    }
  }, [client, reloadKey])

  const value = Number(rate)
  const rateOk = rate.trim() === '' || (Number.isFinite(value) && value >= 0 && value <= 100)
  const sourceOk = title.trim().length >= 3 && /^\d{4}-\d{2}-\d{2}$/.test(date)

  async function save() {
    if (!rule || !rateOk || !sourceOk) return
    // The regulation text itself stays verified; this records where the FIGURE came from.
    const { error } = await client
      .from('regulatory_rules')
      .update({
        export_rate_pkr_per_kwh: rate.trim() === '' ? null : value,
        notes: `Export rate source: ${title.trim()} (${date}). Entered ${new Date().toISOString().slice(0, 10)}.`,
      })
      .eq('id', rule.id)
    setMessage(error ? { ok: false, text: `Not saved: ${error.message}` } : { ok: true, text: 'Saved. Users get it the next time they open the app.' })
    load()
  }

  if (rule === undefined) return <p>Loading…</p>
  if (rule === null)
    return (
      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
        No published net-billing rule in the database. Run supabase/data/reference_2026.sql once.
      </p>
    )

  return (
    <section className="space-y-3 rounded-xl bg-white p-4 ring-1 ring-slate-200">
      <h2 className="text-lg font-bold">Export rate — {rule.name}</h2>
      <p className="text-sm text-slate-700">
        Current figure:{' '}
        <strong>{rule.export_rate_pkr_per_kwh == null ? 'none published (the app uses its built-in news figure, marked unverified)' : `Rs ${rule.export_rate_pkr_per_kwh} per unit`}</strong>
      </p>
      {message && (
        <p role="status" className={`rounded-lg p-3 text-sm ring-1 ${message.ok ? 'bg-brand-50 text-brand-900 ring-brand-200' : 'bg-red-50 text-red-800 ring-red-200'}`}>
          {message.text}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm">
          <span className="font-medium">Rate (Rs per unit; empty = none)</span>
          <input value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3" />
        </label>
        <label className="block text-sm">
          <span className="font-medium">Official source of this figure</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3" />
        </label>
        <label className="block text-sm">
          <span className="font-medium">Source date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3" />
        </label>
      </div>
      {!rateOk && <p className="text-sm text-red-700">Enter a rate from 0 to 100, or leave it empty.</p>}
      {!sourceOk && <p className="text-sm text-amber-800">Enter the official source and its date — only figures from an official document should be saved.</p>}
      <button type="button" disabled={!rateOk || !sourceOk} onClick={save} className="min-h-11 rounded-lg bg-brand-800 px-4 font-semibold text-white disabled:bg-slate-400">
        Save
      </button>
    </section>
  )
}
