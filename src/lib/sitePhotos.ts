/*
  Site photos: stamped with date/time, location and customer ID, then kept
  in this browser's IndexedDB (too large for localStorage). Never uploaded.
*/
import { readExif } from './exif'
import { formatLatLng, formatStampTime } from './siteDetails'

export const MAX_PHOTOS = 6
const MAX_EDGE_PX = 1600
const JPEG_QUALITY = 0.82

export interface SitePhoto {
  id: string
  /** The stamped JPEG. */
  blob: Blob
  /** ISO local time the photo was taken (camera) or the file's time. */
  takenAt: string
  timeSource: 'camera' | 'file'
  lat: number | null
  lng: number | null
  locationSource: 'photo' | 'site' | null
  addedAt: string
}

export interface StampInput {
  takenAt: Date
  timeSource: 'camera' | 'file'
  /** UTC offset recorded by the camera, e.g. "+05:00". */
  offset?: string | null
  lat: number | null
  lng: number | null
  locationSource: 'photo' | 'site' | null
  accuracyM?: number | null
  customerId: string
}

/** The text burned into the photo (English digits so it reads the same everywhere). */
export function stampLines(s: StampInput): string[] {
  let time = formatStampTime(s.takenAt)
  if (s.offset) time = time.replace(/\(UTC[^)]*\)/, `(UTC${s.offset})`)
  const lines = [`${s.timeSource === 'camera' ? 'Taken' : 'File time'}: ${time}`]
  if (s.lat !== null && s.lng !== null) {
    const acc = s.accuracyM ? ` ±${Math.round(s.accuracyM)} m` : ''
    lines.push(`${s.locationSource === 'photo' ? 'Photo GPS' : 'Site'}: ${formatLatLng(s.lat, s.lng)}${acc}`)
  }
  lines.push(`${s.customerId.trim() ? `${s.customerId.trim()} · ` : ''}Solar Faisla`)
  return lines
}

/** Local "YYYY-MM-DDTHH:MM:SS" for a Date. */
function localIso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

/** Read, resize, stamp and return a photo record (not yet saved). */
export async function prepareSitePhoto(
  file: File,
  site: { customerId: string; lat: number | null; lng: number | null; accuracyM: number | null },
): Promise<SitePhoto> {
  const exif = readExif(await file.arrayBuffer())
  const timeSource: 'camera' | 'file' = exif.takenAt ? 'camera' : 'file'
  const takenDate = exif.takenAt ? new Date(exif.takenAt) : new Date(file.lastModified || Date.now())
  const fromPhoto = exif.lat !== null && exif.lng !== null
  const lat = fromPhoto ? exif.lat : site.lat
  const lng = fromPhoto ? exif.lng : site.lng
  const locationSource = fromPhoto ? 'photo' : site.lat !== null ? 'site' : null

  // createImageBitmap applies the EXIF rotation, so phone photos stay upright.
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, MAX_EDGE_PX / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()

  const lines = stampLines({
    takenAt: takenDate,
    timeSource,
    offset: exif.offset,
    lat,
    lng,
    locationSource,
    accuracyM: locationSource === 'site' ? site.accuracyM : null,
    customerId: site.customerId,
  })
  const font = Math.max(14, Math.round(Math.min(w, h) * 0.032))
  const pad = Math.round(font * 0.6)
  const lineH = Math.round(font * 1.3)
  const band = pad * 2 + lineH * lines.length
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.fillRect(0, h - band, w, band)
  ctx.fillStyle = '#ffffff'
  ctx.font = `600 ${font}px system-ui, sans-serif`
  ctx.textBaseline = 'top'
  lines.forEach((line, i) => ctx.fillText(line, pad, h - band + pad + i * lineH, w - pad * 2))

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', JPEG_QUALITY),
  )
  return {
    id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    blob,
    takenAt: localIso(takenDate),
    timeSource,
    lat,
    lng,
    locationSource,
    addedAt: new Date().toISOString(),
  }
}

// ---- IndexedDB storage ----
const DB_NAME = 'solar-faisla'
const STORE = 'sitePhotos'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const req = fn(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(req.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export async function listSitePhotos(): Promise<SitePhoto[]> {
  try {
    const all = await run<SitePhoto[]>('readonly', (s) => s.getAll() as IDBRequest<SitePhoto[]>)
    return all.sort((a, b) => a.addedAt.localeCompare(b.addedAt))
  } catch {
    return []
  }
}

export const saveSitePhoto = (p: SitePhoto) => run('readwrite', (s) => s.put(p))
export const deleteSitePhoto = (id: string) => run('readwrite', (s) => s.delete(id))
export const clearSitePhotos = () => run('readwrite', (s) => s.clear())

/** Display "31 Oct 2026, 14:05" from a stored local ISO time. */
export function photoTimeLabel(p: SitePhoto): string {
  return formatStampTime(new Date(p.takenAt)).replace(/ \(UTC[^)]*\)$/, '')
}
