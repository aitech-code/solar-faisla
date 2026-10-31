import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { useReferenceData } from '../data/referenceContext'
import { tariffFromRow, type TariffRow } from '../data/tariffSchema'
import { baseMonthlyBill } from '../engine/billing'
import { componentsFromDraft, draftFromTariff, draftProblems, rowFromDraft, type SlabText, type TariffDraft } from './tariffDraft'

const PROBLEM_TEXT = {
  version: 'Enter a version name, e.g. the S.R.O. number.',
  date: 'Enter the date the tariff takes effect.',
  rates: 'Some rates are missing or impossible: slabs must increase, the last unprotected slab must be open-ended (leave "up to" empty), rates 0.01–200, fixed 0–5,000.',
  source_for_verified: '"Verified" needs the source document title and its date.',
  url: 'The source link must start with https://',
} as const

export function TariffPanel({ client }: { client: SupabaseClient }) {
  const { tariff: current } = useReferenceData()
  const [rows, setRows] = useState<TariffRow[] | null>(null)
  const [draft, setDraft] = useState<TariffDraft | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  // Bumping this number reloads the list (after save / publish / delete).
  const [reloadKey, setReloadKey] = useState(0)
  const load = () => setReloadKey((k) => k + 1)
  useEffect(() => {
    let active = true
    client
      .from('tariff_rules')
      .select('*')
      .eq('disco_code', 'PESCO')
      .eq('category', 'residential')
      .order('effective_from', { ascending: false })
      .then(({ data, error }) => {
        if (!active) return
        if (error) setMessage({ ok: false, text: `Could not load tariffs: ${error.message}` })
        else setRows(data as TariffRow[])
      })
    return () => {
      active = false
    }
  }, [client, reloadKey])

  async function saveDraft() {
    if (!draft) return
    const components = componentsFromDraft(draft)
    if (!components || draftProblems(draft).length) return
    setBusy(true)
    const { error } = await client.from('tariff_rules').insert(rowFromDraft(draft, components))
    setBusy(false)
    if (error) return setMessage({ ok: false, text: `Not saved: ${error.message}` })
    setMessage({ ok: true, text: 'Saved as a DRAFT. Check it, then press Publish. The public app does not see drafts.' })
    setDraft(null)
    load()
  }

  async function publish(row: TariffRow) {
    if (!window.confirm(`Publish "${row.version_label}"? From ${row.effective_from} every user's savings will use it.`)) return
    setBusy(true)
    const { error } = await client.from('tariff_rules').update({ status: 'published' }).eq('id', row.id)
    if (!error) {
      // Older published versions stay readable (old results can be explained) but are marked superseded.
      await client
        .from('tariff_rules')
        .update({ status: 'superseded' })
        .eq('disco_code', 'PESCO')
        .eq('category', 'residential')
        .eq('status', 'published')
        .lt('effective_from', row.effective_from)
    }
    setBusy(false)
    setMessage(error ? { ok: false, text: `Not published: ${error.message}` } : { ok: true, text: 'Published. Users get it the next time they open the app.' })
    load()
  }

  async function remove(row: TariffRow) {
    if (!window.confirm(`Delete the draft "${row.version_label}"?`)) return
    const { error } = await client.from('tariff_rules').delete().eq('id', row.id).eq('status', 'draft')
    setMessage(error ? { ok: false, text: error.message } : { ok: true, text: 'Draft deleted.' })
    load()
  }

  const problems = draft ? draftProblems(draft) : []
  const preview = draft ? componentsFromDraft(draft) : null
  const previewTariff = preview ? { ...current, ...preview } : null
  const example = previewTariff
    ? baseMonthlyBill(250, { category: 'unprotected', sanctionedLoadKW: 3, phase: 'single', peakShare: 0.2 }, previewTariff).totalRs
    : null

  return (
    <div className="space-y-4">
      {message && (
        <p role="status" className={`rounded-lg p-3 text-sm ring-1 ${message.ok ? 'bg-brand-50 text-brand-900 ring-brand-200' : 'bg-red-50 text-red-800 ring-red-200'}`}>
          {message.text}
        </p>
      )}

      <section className="rounded-xl bg-white p-4 ring-1 ring-slate-200">
        <h2 className="mb-2 text-lg font-bold">Tariff versions (PESCO, residential)</h2>
        {rows === null ? (
          <p>Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-slate-600">None in the database yet: the app uses its built-in S.R.O. 279(I)/2026 tariff. Run supabase/data/reference_2026.sql once.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-600">
                <th className="p-1">Version</th>
                <th className="p-1">Effective</th>
                <th className="p-1">Status</th>
                <th className="p-1">Checked</th>
                <th className="p-1" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-slate-100">
                  <td className="p-1 font-semibold">{r.version_label}</td>
                  <td className="p-1">{r.effective_from}</td>
                  <td className="p-1">{r.status}</td>
                  <td className="p-1">{r.verification_status}</td>
                  <td className="space-x-2 p-1 text-right">
                    {r.status === 'draft' && (
                      <>
                        <button type="button" disabled={busy} onClick={() => publish(r)} className="rounded bg-brand-700 px-2 py-1 text-white">
                          Publish
                        </button>
                        <button type="button" onClick={() => remove(r)} className="rounded px-2 py-1 text-red-700 ring-1 ring-red-200">
                          Delete
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const t = tariffFromRow(r)
                        if (t) setDraft(draftFromTariff(t))
                      }}
                      className="rounded px-2 py-1 ring-1 ring-slate-300"
                    >
                      Copy as new
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!draft && (
          <button type="button" onClick={() => setDraft(draftFromTariff(current))} className="mt-3 min-h-11 rounded-lg bg-brand-800 px-4 font-semibold text-white">
            New version (start from the tariff in use)
          </button>
        )}
      </section>

      {draft && (
        <section className="space-y-4 rounded-xl bg-white p-4 ring-1 ring-slate-200">
          <h2 className="text-lg font-bold">New tariff version</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Text label="Version name (e.g. S.R.O. number)" value={draft.versionLabel} onChange={(v) => setDraft({ ...draft, versionLabel: v })} />
            <Text label="Effective from" type="date" value={draft.effectiveFrom} onChange={(v) => setDraft({ ...draft, effectiveFrom: v })} />
            <Text label="Source document title" value={draft.sourceTitle} onChange={(v) => setDraft({ ...draft, sourceTitle: v })} />
            <Text label="Source document date" type="date" value={draft.documentDate} onChange={(v) => setDraft({ ...draft, documentDate: v })} />
            <Text label="Source link (https, optional)" value={draft.sourceUrl} onChange={(v) => setDraft({ ...draft, sourceUrl: v })} />
            <Text label="Where in the document (annex, page)" value={draft.notes} onChange={(v) => setDraft({ ...draft, notes: v })} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5" checked={draft.verified} onChange={(e) => setDraft({ ...draft, verified: e.target.checked })} />I checked every
            rate against the official document
          </label>

          <SlabEditor title="Lifeline (no fixed charge)" slabs={draft.lifeline} onChange={(s) => setDraft({ ...draft, lifeline: s })} />
          <SlabEditor title="Protected (exactly 2 slabs)" slabs={draft.protected} onChange={(s) => setDraft({ ...draft, protected: s })} />
          <SlabEditor title="Unprotected (last slab: leave “up to” empty)" slabs={draft.unprotected} onChange={(s) => setDraft({ ...draft, unprotected: s })} canResize />

          <div className="grid gap-3 sm:grid-cols-3">
            <Text label="Time-of-use from (kW)" value={draft.touFromSanctionedKW} onChange={(v) => setDraft({ ...draft, touFromSanctionedKW: v })} />
            <Text label="ToU peak (Rs/kWh)" value={draft.touPeak} onChange={(v) => setDraft({ ...draft, touPeak: v })} />
            <Text label="ToU off-peak (Rs/kWh)" value={draft.touOffPeak} onChange={(v) => setDraft({ ...draft, touOffPeak: v })} />
            <Text label="ToU fixed (Rs/kW/month)" value={draft.touFixedPerKW} onChange={(v) => setDraft({ ...draft, touFixedPerKW: v })} />
            <Text label="ToU fixed on % of load" value={draft.touFixedLoadSharePct} onChange={(v) => setDraft({ ...draft, touFixedLoadSharePct: v })} />
            <Text label="Minimum charge single-phase (Rs)" value={draft.minSingle} onChange={(v) => setDraft({ ...draft, minSingle: v })} />
            <Text label="Minimum charge three-phase (Rs)" value={draft.minThree} onChange={(v) => setDraft({ ...draft, minThree: v })} />
          </div>

          <p className="rounded-lg bg-slate-50 p-3 text-sm">
            Check: 250 units, 3 kW, unprotected →{' '}
            <strong>{example === null ? 'rates not valid yet' : `Rs ${example.toLocaleString('en-US')} before taxes`}</strong>
          </p>
          {problems.length > 0 && (
            <ul className="list-disc space-y-1 rounded-lg bg-amber-50 p-3 ps-8 text-sm text-amber-900">
              {problems.map((p) => (
                <li key={p}>{PROBLEM_TEXT[p]}</li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <button type="button" disabled={busy || problems.length > 0} onClick={saveDraft} className="min-h-11 rounded-lg bg-brand-800 px-4 font-semibold text-white disabled:bg-slate-400">
              Save as draft
            </button>
            <button type="button" onClick={() => setDraft(null)} className="min-h-11 rounded-lg px-4 ring-1 ring-slate-300">
              Cancel
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

function Text({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; type?: string }) {
  return (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3" />
    </label>
  )
}

function SlabEditor({ title, slabs, onChange, canResize }: { title: string; slabs: SlabText[]; onChange: (s: SlabText[]) => void; canResize?: boolean }) {
  const set = (i: number, key: keyof SlabText, v: string) => onChange(slabs.map((s, j) => (j === i ? { ...s, [key]: v } : s)))
  return (
    <fieldset className="rounded-lg p-3 ring-1 ring-slate-200">
      <legend className="px-1 font-semibold">{title}</legend>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-slate-600">
            <th className="p-1">Up to (units)</th>
            <th className="p-1">Rate (Rs/kWh)</th>
            <th className="p-1">Fixed (Rs/kW/month)</th>
          </tr>
        </thead>
        <tbody>
          {slabs.map((s, i) => (
            <tr key={i}>
              {(['upTo', 'rate', 'fixedPerKW'] as const).map((k) => (
                <td key={k} className="p-1">
                  <input
                    aria-label={`${title} row ${i + 1} ${k}`}
                    value={s[k]}
                    onChange={(e) => set(i, k, e.target.value)}
                    className="min-h-10 w-full rounded border border-slate-300 px-2"
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {canResize && (
        <div className="mt-2 flex gap-2 text-sm">
          <button type="button" onClick={() => onChange([...slabs, { upTo: '', rate: '', fixedPerKW: '' }])} className="rounded px-2 py-1 ring-1 ring-slate-300">
            + Add slab (then give the previous one its “up to”)
          </button>
          <button type="button" disabled={slabs.length <= 2} onClick={() => onChange(slabs.slice(0, -1))} className="rounded px-2 py-1 ring-1 ring-slate-300">
            − Remove last
          </button>
        </div>
      )}
    </fieldset>
  )
}
