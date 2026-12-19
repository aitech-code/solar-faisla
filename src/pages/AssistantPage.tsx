import { useMemo, useRef, useState } from 'react'
import type { AgentStep } from '../ai/agent'
import type { TranslationKey } from '../i18n/translations'
import { useLanguage } from '../i18n/useLanguage'
import { buildAgentContext } from '../lib/agentContext'
import SimpleMarkdown from '../components/SimpleMarkdown'
import { AiError, askAgent, type AgentMessage } from '../lib/aiClient'
import { loadStoredForm } from '../lib/calculatorForm'
import { loadStoredQuotes } from '../lib/savingsModel'

interface Turn extends AgentMessage {
  steps?: AgentStep[]
}

const STEP_KEYS: Record<string, TranslationKey> = {
  size_system: 'as_step_size_system',
  estimate_savings: 'as_step_estimate_savings',
  check_quote: 'as_step_check_quote',
  lookup_rules: 'as_step_lookup_rules',
  list_cities: 'as_step_list_cities',
}

/** AI Adviser: an agent that plans, calls the app's own tested tools, and explains in English or Urdu. */
export function AssistantPage() {
  const { t, language } = useLanguage()
  const [turns, setTurns] = useState<Turn[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<TranslationKey | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const context = useMemo(() => buildAgentContext(loadStoredForm(), loadStoredQuotes()), [])

  const ask = async (question: string) => {
    const q = question.trim()
    if (!q || busy) return
    const next: Turn[] = [...turns, { role: 'user', content: q }]
    setTurns(next)
    setInput('')
    setBusy(true)
    setError(null)
    try {
      const reply = await askAgent(
        next.map(({ role, content }) => ({ role, content })),
        language,
        context,
      )
      setTurns([...next, { role: 'assistant', content: reply.answer || '—', steps: reply.steps }])
    } catch (e) {
      setError(`ai_err_${e instanceof AiError ? e.code : 'failed'}` as TranslationKey)
      setTurns(turns)
      setInput(q)
    } finally {
      setBusy(false)
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }))
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">
          <span aria-hidden="true">✨ </span>
          {t('card_assistant_title')}
        </h1>
        <p className="mt-1 text-slate-700">{t('as_intro')}</p>
        <p className="mt-1 text-sm text-slate-600">{t('as_context_note')}</p>
      </header>

      {turns.length === 0 && (
        <section aria-labelledby="as-ex" className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-100">
          <h2 id="as-ex" className="font-semibold text-slate-800">{t('as_examples')}</h2>
          <div className="mt-2 flex flex-col gap-2">
            {(['as_ex1', 'as_ex2', 'as_ex3'] as const).map((k) => (
              <button key={k} type="button" disabled={busy} onClick={() => ask(t(k))} className="min-h-11 rounded-xl bg-brand-50 px-3 py-2 text-start font-semibold text-brand-900 ring-1 ring-brand-200 hover:bg-brand-100">
                {t(k)}
              </button>
            ))}
          </div>
        </section>
      )}

      <ol className="space-y-3" aria-live="polite">
        {turns.map((turn, i) => (
          <li key={i} className={'rounded-2xl p-4 ' + (turn.role === 'user' ? 'ms-8 bg-brand-700 text-white' : 'me-4 bg-white shadow-sm ring-1 ring-brand-100')}>
            <p className={'text-xs font-semibold ' + (turn.role === 'user' ? 'text-brand-100' : 'text-slate-600')}>{t(turn.role === 'user' ? 'as_you' : 'as_adviser')}</p>
            <div className="mt-1 leading-relaxed">
              {turn.role === 'user' ? <span className="whitespace-pre-wrap">{turn.content}</span> : <SimpleMarkdown text={turn.content} />}
            </div>
            {turn.steps && turn.steps.length > 0 && (
              <details className="mt-3 rounded-lg bg-slate-50 p-2 text-sm text-slate-700">
                <summary className="cursor-pointer font-semibold">
                  {t('as_steps')} ({turn.steps.length})
                </summary>
                <ol className="mt-2 list-decimal space-y-1 ps-6">
                  {turn.steps.map((s, j) => (
                    <li key={j}>
                      {STEP_KEYS[s.tool] ? t(STEP_KEYS[s.tool]) : s.tool}
                      {s.tool === 'lookup_rules' && Array.isArray((s.result as { results?: unknown[] })?.results) && (
                        <span className="block text-xs text-slate-500">
                          {((s.result as { results: { source: string }[] }).results).map((r) => r.source).join(' · ')}
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </li>
        ))}
        {busy && (
          <li className="me-4 rounded-2xl bg-white p-4 text-slate-600 shadow-sm ring-1 ring-brand-100" role="status">
            {t('as_thinking')}
          </li>
        )}
      </ol>
      <div ref={endRef} />

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800">
          {t(error)}
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void ask(input)
        }}
        className="flex gap-2"
      >
        <label htmlFor="as-input" className="sr-only">
          {t('as_placeholder')}
        </label>
        <input
          id="as-input"
          value={input}
          maxLength={1000}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('as_placeholder')}
          className="min-h-12 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base focus:border-brand-600"
        />
        <button type="submit" disabled={busy || !input.trim()} className="min-h-12 rounded-xl bg-brand-700 px-5 font-bold text-white hover:bg-brand-800 disabled:opacity-50">
          {t('as_send')}
        </button>
      </form>
      {turns.length > 0 && (
        <button type="button" onClick={() => setTurns([])} disabled={busy} className="text-sm font-semibold text-brand-700 underline">
          {t('as_clear')}
        </button>
      )}
      <p className="text-xs text-slate-600">{t('as_privacy')}</p>
      <p className="text-xs text-slate-600">{t('as_disclaimer')}</p>
    </div>
  )
}
