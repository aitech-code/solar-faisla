import { describe, expect, it } from 'vitest'
import { parseBlocks } from './simpleMarkdown'

describe('SimpleMarkdown', () => {
  it('splits paragraphs, bullets and numbered lists', () => {
    const b = parseBlocks('**Short answer:** 5.5 kWp.\n\n- one\n- **two**\n\n1. first\n2. second\nTail')
    expect(b.map((x) => x.kind)).toEqual(['p', 'ul', 'ol', 'p'])
    expect(b[1]).toEqual({ kind: 'ul', items: ['one', '**two**'] })
  })
})
