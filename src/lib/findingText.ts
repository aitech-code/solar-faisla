import type { Finding } from '../engine/quotes'
import type { TranslationKey } from '../i18n/translations'

type T = (key: TranslationKey, values?: Record<string, string | number>) => string
const fmt = (n: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(n)

/** The sentence shown for a quotation finding (Quotes page and Report use the same text). */
export function findingText(f: Finding, t: T): string {
  const params: Record<string, string | number> = { ...f.params }
  if (typeof params.part === 'string') params.part = t(`qpart_${params.part}` as TranslationKey)
  for (const k of ['total', 'sum', 'diff', 'rate', 'expected', 'amount'] as const) {
    if (typeof params[k] === 'number') params[k] = fmt(params[k] as number)
  }
  return t(`qf_${f.code}` as TranslationKey, params)
}
