import { describe, expect, it } from 'vitest'
import { EQUIPMENT_GUIDE } from './equipmentGuide'

describe('equipment guide', () => {
  it('English and Urdu have the same sections and the same number of points', () => {
    const shape = (l: 'en' | 'ur') => EQUIPMENT_GUIDE[l].map((s) => [s.id, s.points.length])
    expect(shape('ur')).toEqual(shape('en'))
  })
  it('Urdu text is written in Urdu script and nothing is empty', () => {
    for (const s of EQUIPMENT_GUIDE.ur) {
      expect(/[؀-ۿ]/.test(s.title)).toBe(true)
      for (const p of s.points) {
        expect(/[؀-ۿ]/.test(p.text), p.heading).toBe(true)
        expect(p.heading.trim()).not.toBe('')
      }
    }
  })
  it('regulation numbers quoted are the same in both languages', () => {
    const refs = (l: 'en' | 'ur') => EQUIPMENT_GUIDE[l].flatMap((s) => s.points.flatMap((p) => p.text.match(/\d\(\d\)(\(v\))?/g) ?? []))
    expect(refs('ur')).toEqual(refs('en'))
  })
  it('recommends no brands (independence policy)', () => {
    const text = JSON.stringify(EQUIPMENT_GUIDE).toLowerCase()
    for (const brand of ['jinko', 'longi', 'ja solar', 'trina', 'canadian', 'solax', 'solis', 'growatt', 'huawei', 'inverex', 'knox', 'itel']) {
      expect(text.includes(brand), brand).toBe(false)
    }
  })
})
