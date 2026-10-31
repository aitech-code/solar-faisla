import { describe, expect, it } from 'vitest'
import { readExif } from './exif'

/** Builds a tiny big-endian JPEG with an EXIF block (capture time, offset, GPS). */
function jpegWithExif(opts: { time?: string; offset?: string; gps?: boolean; littleEndian?: boolean }): ArrayBuffer {
  const le = !!opts.littleEndian
  const tiff = new DataView(new ArrayBuffer(400))
  const w16 = (o: number, v: number) => tiff.setUint16(o, v, le)
  const w32 = (o: number, v: number) => tiff.setUint32(o, v, le)
  const str = (o: number, s: string) => [...s].forEach((c, i) => tiff.setUint8(o + i, c.charCodeAt(0)))
  w16(0, le ? 0x4949 : 0x4d4d)
  w16(2, 0x2a)
  w32(4, 8)
  // IFD0 at 8: ExifIFD pointer, GPS pointer
  w16(8, 2)
  w16(10, 0x8769); w16(12, 4); w32(14, 1); w32(18, 40)
  w16(22, 0x8825); w16(24, 4); w32(26, 1); w32(30, opts.gps ? 120 : 0)
  w32(34, 0)
  // Exif IFD at 40
  const entries: [number, string][] = []
  if (opts.time) entries.push([0x9003, opts.time])
  if (opts.offset) entries.push([0x9011, opts.offset])
  w16(40, entries.length)
  let data = 80
  entries.forEach(([tag, s], i) => {
    const e = 42 + i * 12
    w16(e, tag); w16(e + 2, 2); w32(e + 4, s.length + 1); w32(e + 8, data)
    str(data, s)
    data += s.length + 1
  })
  if (opts.gps) {
    // GPS IFD at 120: N 34° 0' 52" , E 71° 34' 3"
    w16(120, 4)
    const ent = (i: number, tag: number, type: number, count: number, val: number) => {
      const e = 122 + i * 12
      w16(e, tag); w16(e + 2, type); w32(e + 4, count); w32(e + 8, val)
    }
    ent(0, 1, 2, 2, 0); tiff.setUint8(122 + 8, 'N'.charCodeAt(0))
    ent(1, 2, 5, 3, 200)
    ent(2, 3, 2, 2, 0); tiff.setUint8(122 + 24 + 8, 'E'.charCodeAt(0))
    ent(3, 4, 5, 3, 240)
    const rat = (o: number, vals: number[]) => vals.forEach((v, i) => { w32(o + i * 8, v); w32(o + i * 8 + 4, 1) })
    rat(200, [34, 0, 52])
    rat(240, [71, 34, 3])
  }
  const tiffBytes = new Uint8Array(tiff.buffer)
  const app1Len = 2 + 6 + tiffBytes.length
  const out = new Uint8Array(4 + app1Len + 2)
  out.set([0xff, 0xd8, 0xff, 0xe1, app1Len >> 8, app1Len & 0xff], 0)
  out.set([0x45, 0x78, 0x69, 0x66, 0, 0], 6)
  out.set(tiffBytes, 12)
  out.set([0xff, 0xd9], 12 + tiffBytes.length)
  return out.buffer
}

describe('readExif', () => {
  it('reads the capture time and offset', () => {
    const r = readExif(jpegWithExif({ time: '2026:10:31 14:05:09', offset: '+05:00' }))
    expect(r.takenAt).toBe('2026-10-31T14:05:09')
    expect(r.offset).toBe('+05:00')
    expect(r.lat).toBeNull()
  })
  it('reads GPS in either byte order', () => {
    for (const littleEndian of [false, true]) {
      const r = readExif(jpegWithExif({ time: '2026:10:31 14:05:09', gps: true, littleEndian }))
      expect(r.lat).toBeCloseTo(34 + 52 / 3600, 6)
      expect(r.lng).toBeCloseTo(71 + 34 / 60 + 3 / 3600, 6)
    }
  })
  it('returns nothing for photos without EXIF or non-JPEG data', () => {
    expect(readExif(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]).buffer)).toEqual({ takenAt: null, offset: null, lat: null, lng: null })
    expect(readExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer).takenAt).toBeNull()
    expect(readExif(jpegWithExif({ time: '0000:00:00 00:00:00' })).takenAt).toBeNull()
  })
  it('never throws on truncated data', () => {
    const full = new Uint8Array(jpegWithExif({ time: '2026:10:31 14:05:09', gps: true }))
    expect(() => readExif(full.slice(0, 60).buffer)).not.toThrow()
  })
})
