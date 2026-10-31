/*
  Minimal JPEG EXIF reader: only the original capture time and GPS position.
  Used so a site photo shows WHEN it was taken (not when it was added to the app).
  Returns nulls for anything missing or malformed; never throws.
*/

export interface PhotoExif {
  /** "YYYY-MM-DDTHH:MM:SS" local camera time, or null. */
  takenAt: string | null
  /** e.g. "+05:00" when the camera recorded it, else null. */
  offset: string | null
  lat: number | null
  lng: number | null
}

const NONE: PhotoExif = { takenAt: null, offset: null, lat: null, lng: null }

export function readExif(buffer: ArrayBuffer): PhotoExif {
  try {
    return parse(new DataView(buffer))
  } catch {
    return { ...NONE }
  }
}

function parse(v: DataView): PhotoExif {
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return { ...NONE }
  let pos = 2
  while (pos + 4 <= v.byteLength) {
    const marker = v.getUint16(pos)
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) break // start of image data
    const len = v.getUint16(pos + 2)
    if (marker === 0xffe1 && v.getUint32(pos + 4) === 0x45786966 /* "Exif" */) {
      return parseTiff(v, pos + 10)
    }
    pos += 2 + len
  }
  return { ...NONE }
}

function parseTiff(v: DataView, tiff: number): PhotoExif {
  const order = v.getUint16(tiff)
  const le = order === 0x4949
  if (!le && order !== 0x4d4d) return { ...NONE }
  const u16 = (o: number) => v.getUint16(tiff + o, le)
  const u32 = (o: number) => v.getUint32(tiff + o, le)
  if (u16(2) !== 0x2a) return { ...NONE }

  type Entry = { type: number; count: number; valueOffset: number }
  const readIfd = (off: number): Map<number, Entry> => {
    const map = new Map<number, Entry>()
    const n = u16(off)
    for (let i = 0; i < n; i++) {
      const e = off + 2 + i * 12
      const type = u16(e + 2)
      const count = u32(e + 4)
      const size = ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 } as Record<number, number>)[type] ?? 1
      map.set(u16(e), { type, count, valueOffset: size * count <= 4 ? e + 8 : u32(e + 8) })
    }
    return map
  }
  const ascii = (e: Entry | undefined): string | null => {
    if (!e || e.type !== 2) return null
    let s = ''
    for (let i = 0; i < e.count; i++) {
      const c = v.getUint8(tiff + e.valueOffset + i)
      if (c === 0) break
      s += String.fromCharCode(c)
    }
    return s.trim() || null
  }
  const rationals = (e: Entry | undefined): number[] | null => {
    if (!e || e.type !== 5) return null
    const out: number[] = []
    for (let i = 0; i < e.count; i++) {
      const num = u32(e.valueOffset + i * 8)
      const den = u32(e.valueOffset + i * 8 + 4)
      out.push(den === 0 ? NaN : num / den)
    }
    return out
  }

  const ifd0 = readIfd(u32(4))
  let takenAt: string | null = null
  let offset: string | null = null
  const exifPtr = ifd0.get(0x8769)
  if (exifPtr && u32(exifPtr.valueOffset) > 0) {
    const exif = readIfd(u32(exifPtr.valueOffset))
    takenAt = toIso(ascii(exif.get(0x9003)))
    const off = ascii(exif.get(0x9011))
    offset = off && /^[+-]\d{2}:\d{2}$/.test(off) ? off : null
  }
  if (!takenAt) takenAt = toIso(ascii(ifd0.get(0x0132)))

  let lat: number | null = null
  let lng: number | null = null
  const gpsPtr = ifd0.get(0x8825)
  // A broken GPS block must not lose the capture time, so it is read separately.
  if (gpsPtr && u32(gpsPtr.valueOffset) > 0) {
    try {
      const gps = readIfd(u32(gpsPtr.valueOffset))
      const dms = (r: number[] | null) => (r && r.length === 3 && r.every(Number.isFinite) ? r[0] + r[1] / 60 + r[2] / 3600 : null)
      const la = dms(rationals(gps.get(2)))
      const lo = dms(rationals(gps.get(4)))
      if (la !== null && lo !== null && !(la === 0 && lo === 0)) {
        lat = ascii(gps.get(1)) === 'S' ? -la : la
        lng = ascii(gps.get(3)) === 'W' ? -lo : lo
      }
    } catch {
      lat = null
      lng = null
    }
  }
  return { takenAt, offset, lat, lng }
}

/** "2026:10:31 14:05:09" → "2026-10-31T14:05:09"; rejects zeros/garbage. */
function toIso(s: string | null): string | null {
  const m = s?.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/)
  if (!m || m[1] === '0000') return null
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`
}
