/* Parses the small markdown subset the AI adviser writes. */
export type Block = { kind: 'p'; lines: string[] } | { kind: 'ul' | 'ol'; items: string[] }

export function parseBlocks(src: string): Block[] {
  const blocks: Block[] = []
  for (const raw of src.replace(/\r/g, '').split('\n')) {
    const line = raw.trim()
    const last = blocks.at(-1)
    if (!line) {
      blocks.push({ kind: 'p', lines: [] })
      continue
    }
    const bullet = /^[-*•]\s+(.*)$/.exec(line)
    const num = /^\d+[.)]\s+(.*)$/.exec(line)
    if (bullet || num) {
      const kind = bullet ? 'ul' : 'ol'
      const item = (bullet ?? num)![1]
      if (last && last.kind === kind) last.items.push(item)
      else blocks.push({ kind, items: [item] })
      continue
    }
    const heading = /^#{1,6}\s+(.*)$/.exec(line)
    const text = heading ? `**${heading[1]}**` : line
    if (last && last.kind === 'p' && last.lines.length > 0) last.lines.push(text)
    else blocks.push({ kind: 'p', lines: [text] })
  }
  return blocks.filter((b) => (b.kind === 'p' ? b.lines.length > 0 : b.items.length > 0))
}
