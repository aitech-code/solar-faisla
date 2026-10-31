import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { findCity, nearestCity } from '../data/cities'
import { useLanguage } from '../i18n/useLanguage'
import { loadStoredForm, storeForm } from '../lib/calculatorForm'
import {
  EMPTY_SITE,
  SOLAR_DATA_RADIUS_KM,
  formatLatLng,
  formatStampTime,
  googleMapsUrl,
  isolateLtr,
  loadSite,
  newCustomerId,
  parseCoordinates,
  saveSite,
  type SiteDetails,
} from '../lib/siteDetails'
import {
  MAX_PHOTOS,
  clearSitePhotos,
  deleteSitePhoto,
  listSitePhotos,
  photoTimeLabel,
  prepareSitePhoto,
  saveSitePhoto,
  type SitePhoto,
} from '../lib/sitePhotos'

const inputClass = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-brand-600'
const buttonClass = 'min-h-12 rounded-xl px-4 font-semibold'

type GpsState = 'idle' | 'working' | 'denied' | 'failed' | 'unsupported'

/** Site and customer details: name, ID, exact location and stamped site photos. All kept on this device. */
export function SitePage() {
  const { t, language } = useLanguage()
  const [calcCityId, setCalcCityId] = useState(() => loadStoredForm().cityId)
  const [site, setSite] = useState<SiteDetails>(() => {
    const s = loadSite()
    return s.customerId ? s : { ...s, customerId: newCustomerId() }
  })
  const [gps, setGps] = useState<GpsState>('idle')
  const [paste, setPaste] = useState('')
  const [pasteError, setPasteError] = useState(false)
  const [photos, setPhotos] = useState<SitePhoto[]>([])
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoError, setPhotoError] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => saveSite(site), [site])
  useEffect(() => {
    let alive = true
    listSitePhotos().then((p) => alive && setPhotos(p))
    return () => {
      alive = false
    }
  }, [])

  const update = (patch: Partial<SiteDetails>) => setSite((s) => ({ ...s, ...patch }))

  const requestGps = () => {
    if (!('geolocation' in navigator)) return setGps('unsupported')
    setGps('working')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        update({
          location: {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracyM: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
            source: 'gps',
            recordedAt: new Date(pos.timestamp || Date.now()).toISOString(),
          },
        })
        setGps('idle')
      },
      (err) => setGps(err.code === err.PERMISSION_DENIED ? 'denied' : 'failed'),
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 },
    )
  }

  const applyPasted = () => {
    const c = parseCoordinates(paste)
    if (!c) return setPasteError(true)
    setPasteError(false)
    setPaste('')
    update({ location: { ...c, accuracyM: null, source: 'manual', recordedAt: new Date().toISOString() } })
  }

  const addPhoto = async (file: File | undefined) => {
    if (!file) return
    setPhotoError(false)
    setPhotoBusy(true)
    try {
      const photo = await prepareSitePhoto(file, {
        customerId: site.customerId,
        lat: site.location?.lat ?? null,
        lng: site.location?.lng ?? null,
        accuracyM: site.location?.accuracyM ?? null,
      })
      await saveSitePhoto(photo)
      setPhotos(await listSitePhotos())
    } catch {
      setPhotoError(true)
    } finally {
      setPhotoBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const removePhoto = async (id: string) => {
    await deleteSitePhoto(id).catch(() => undefined)
    setPhotos(await listSitePhotos())
  }

  const clearAll = async () => {
    if (!confirmClear) return setConfirmClear(true)
    await clearSitePhotos().catch(() => undefined)
    setPhotos([])
    setSite({ ...EMPTY_SITE, customerId: newCustomerId() })
    setConfirmClear(false)
  }

  const loc = site.location
  const nearest = loc ? nearestCity(loc.lat, loc.lng) : null
  const applyNearestCity = () => {
    if (!nearest) return
    storeForm({ ...loadStoredForm(), cityId: nearest.city.id })
    setCalcCityId(nearest.city.id)
  }
  const full = photos.length >= MAX_PHOTOS

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">{t('card_site_title')}</h1>
        <p className="mt-1 text-slate-700">{t('site_intro')}</p>
      </header>

      <Card title={t('site_customer')}>
        <label className="block">
          <span className="font-semibold">{t('site_name')}</span>
          <input className={inputClass} value={site.customerName} maxLength={120} autoComplete="off" onChange={(e) => update({ customerName: e.target.value })} />
          <span className="text-sm text-slate-600">{t('site_name_hint')}</span>
        </label>
        <div className="mt-4">
          <label htmlFor="site-id" className="font-semibold">{t('site_id')}</label>
          <div className="mt-1 flex gap-2">
            <input id="site-id" className={inputClass + ' mt-0'} dir="ltr" value={site.customerId} maxLength={40} autoComplete="off" onChange={(e) => update({ customerId: e.target.value })} />
            <button type="button" className={buttonClass + ' shrink-0 bg-brand-50 text-brand-800 ring-1 ring-brand-200'} onClick={() => update({ customerId: newCustomerId() })}>
              {t('site_newId')}
            </button>
          </div>
        </div>
      </Card>

      <Card title={t('site_location')}>
        <button type="button" onClick={requestGps} disabled={gps === 'working'} className={buttonClass + ' w-full bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-60 sm:w-auto'}>
          <span aria-hidden="true">📍 </span>
          {t('site_useGps')}
        </button>
        <p role="status" className="mt-2 text-sm">
          {gps === 'working' && <span className="text-slate-700">{t('site_gpsWorking')}</span>}
          {gps === 'denied' && <span className="text-red-700">{t('site_gpsDenied')}</span>}
          {gps === 'failed' && <span className="text-red-700">{t('site_gpsFailed')}</span>}
          {gps === 'unsupported' && <span className="text-red-700">{t('site_gpsUnsupported')}</span>}
        </p>

        {loc && (
          <div className="mt-3 rounded-xl bg-brand-50 p-3 ring-1 ring-brand-100">
            <p className="text-sm text-slate-600">{t('site_coords')}</p>
            <p className="text-lg font-bold" dir="ltr">{formatLatLng(loc.lat, loc.lng)}</p>
            {loc.accuracyM !== null && <p className="text-sm">{t('site_accuracy', { m: Math.round(loc.accuracyM) })}</p>}
            <p className="text-sm text-slate-600">
              {t(loc.source === 'gps' ? 'site_source_gps' : 'site_source_manual', { time: loc.recordedAt ? isolateLtr(formatStampTime(new Date(loc.recordedAt))) : '—' })}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <a href={googleMapsUrl(loc.lat, loc.lng)} target="_blank" rel="noopener noreferrer" className={buttonClass + ' inline-flex items-center bg-white text-brand-800 ring-1 ring-brand-200'}>
                {t('site_openMaps')} ↗
              </a>
              <button type="button" onClick={() => update({ location: null })} className={buttonClass + ' bg-white text-slate-700 ring-1 ring-slate-300'}>
                {t('site_removeLocation')}
              </button>
            </div>
            {nearest && (
              <div className="mt-3 text-sm">
                <p>{t('site_nearest', { city: nearest.city[language], km: Math.round(nearest.km) })}</p>
                {calcCityId === nearest.city.id ? (
                  <p className="mt-1 font-semibold text-brand-800">✓ {t('site_cityInUse', { city: nearest.city[language] })}</p>
                ) : (
                  <>
                    <p className="mt-1 text-slate-600">{t('site_cityInUse', { city: findCity(calcCityId)[language] })}</p>
                    <button type="button" onClick={applyNearestCity} className={buttonClass + ' mt-2 bg-white text-brand-800 ring-1 ring-brand-200'}>
                      {t('site_useCity', { city: nearest.city[language] })}
                    </button>
                  </>
                )}
                {nearest.km > SOLAR_DATA_RADIUS_KM && (
                  <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-amber-900">
                    {t('site_farWarning', { km: Math.round(nearest.km), city: nearest.city[language] })}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="mt-4">
          <label htmlFor="site-paste" className="font-semibold">{t('site_paste')}</label>
          <div className="mt-1 flex flex-col gap-2 sm:flex-row">
            <input
              id="site-paste"
              className={inputClass + ' mt-0' + (pasteError ? ' border-red-600 ring-1 ring-red-600' : '')}
              dir="ltr"
              inputMode="text"
              value={paste}
              placeholder="34.014440, 71.567500"
              aria-invalid={pasteError}
              aria-describedby="site-paste-hint"
              onChange={(e) => {
                setPaste(e.target.value)
                setPasteError(false)
              }}
            />
            <button type="button" onClick={applyPasted} className={buttonClass + ' shrink-0 bg-brand-50 text-brand-800 ring-1 ring-brand-200'}>
              {t('site_paste_btn')}
            </button>
          </div>
          {pasteError && <p className="mt-1 text-sm text-red-700">{t('site_paste_error')}</p>}
          <p id="site-paste-hint" className="mt-1 text-sm text-slate-600">{t('site_paste_hint')}</p>
        </div>
      </Card>

      <Card title={t('site_photos')}>
        <p className="text-sm text-slate-700">{t('site_photos_hint', { max: MAX_PHOTOS })}</p>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="sr-only" id="site-photo" disabled={full || photoBusy} onChange={(e) => addPhoto(e.target.files?.[0])} />
        <label
          htmlFor="site-photo"
          className={buttonClass + ' mt-3 inline-flex cursor-pointer items-center bg-brand-700 text-white hover:bg-brand-800' + (full || photoBusy ? ' pointer-events-none opacity-60' : '')}
        >
          <span aria-hidden="true">📷 </span>
          {photoBusy ? t('site_photoWorking') : t('site_addPhoto')}
        </label>
        <p role="status" className="mt-2 text-sm">
          {photoError && <span className="text-red-700">{t('site_photoFailed')}</span>}
          {full && <span className="text-slate-700">{t('site_photoLimit', { max: MAX_PHOTOS })}</span>}
        </p>
        {photos.length > 0 && (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {photos.map((p, i) => (
              <PhotoCard key={p.id} photo={p} index={i} customerId={site.customerId} onDelete={() => removePhoto(p.id)} />
            ))}
          </ul>
        )}
      </Card>

      <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">{t('site_privacy')}</p>
      <button
        type="button"
        onClick={clearAll}
        onBlur={() => setConfirmClear(false)}
        className={buttonClass + (confirmClear ? ' bg-red-700 text-white' : ' bg-white text-red-700 ring-1 ring-red-300')}
      >
        {confirmClear ? t('site_clearAgain') : t('site_clear')}
      </button>
    </div>
  )
}

function PhotoCard({ photo, index, customerId, onDelete }: { photo: SitePhoto; index: number; customerId: string; onDelete: () => void }) {
  const { t } = useLanguage()
  const url = useMemo(() => URL.createObjectURL(photo.blob), [photo.blob])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  const time = isolateLtr(photoTimeLabel(photo))
  const fileName = `${customerId.trim() || 'site'}-photo-${index + 1}.jpg`
  return (
    <li className="overflow-hidden rounded-xl ring-1 ring-slate-200">
      <img src={url} alt={t('site_time_camera', { time })} className="block w-full" />
      <div className="space-y-1 p-2 text-sm">
        <p>{t(photo.timeSource === 'camera' ? 'site_time_camera' : 'site_time_file', { time })}</p>
        {photo.lat !== null && photo.lng !== null && (
          <p className="text-slate-600">
            {t(photo.locationSource === 'photo' ? 'site_loc_photo' : 'site_loc_site')}: <span dir="ltr">{formatLatLng(photo.lat, photo.lng)}</span>
          </p>
        )}
        <div className="flex gap-2 pt-1">
          <a href={url} download={fileName} className="min-h-10 rounded-lg bg-brand-50 px-3 py-2 font-semibold text-brand-800 ring-1 ring-brand-200">
            {t('site_download')}
          </a>
          <button type="button" onClick={onDelete} className="min-h-10 rounded-lg bg-white px-3 py-2 font-semibold text-red-700 ring-1 ring-red-300">
            {t('site_delete')}
          </button>
        </div>
      </div>
    </li>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-100 md:p-5">
      <h2 className="mb-3 text-lg font-bold text-slate-900">{title}</h2>
      {children}
    </section>
  )
}
