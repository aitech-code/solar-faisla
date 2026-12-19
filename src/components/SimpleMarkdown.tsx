/*
  Renders the small markdown subset the AI adviser writes (paragraphs, "- " bullets,
  "1. " lists, **bold**) as React elements. No HTML is injected, so it is safe.
*/
import type { ReactNode } from 'react'
import { parseBlocks } from '../lib/simpleMarkdown'

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = []
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  parts.forEach((p, i) => {
    if (p.startsWith('**') && p.endsWith('**') && p.length > 4) out.push(<strong key={i}>{p.slice(2, -2)}</strong>)
    else if (p) out.push(p.replace(/\*\*/g, ''))
  })
  return out
}

export default function SimpleMarkdown({ text }: { text: string }) {
  return (
    <div className="space-y-2">
      {parseBlocks(text).map((b, i) =>
        b.kind === 'p' ? (
          <p key={i}>
            {b.lines.map((l, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {inline(l)}
              </span>
            ))}
          </p>
        ) : b.kind === 'ul' ? (
          <ul key={i} className="list-disc space-y-1 ps-6">
            {b.items.map((it, j) => (
              <li key={j}>{inline(it)}</li>
            ))}
          </ul>
        ) : (
          <ol key={i} className="list-decimal space-y-1 ps-6">
            {b.items.map((it, j) => (
              <li key={j}>{inline(it)}</li>
            ))}
          </ol>
        ),
      )}
    </div>
  )
}
