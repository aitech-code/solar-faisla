# Phase 9: Going live and installing as an app

## What makes Solar Faisla an app

| Part | File | Purpose |
|---|---|---|
| App details | `public/manifest.webmanifest` | Name, emerald colour, full-screen ("standalone") and icons, so phones offer **"Install app" / "Add to Home screen"** |
| Icons | `public/icons/` | 192 and 512 px icons, a "maskable" icon for Android's round and squircle shapes, and an Apple icon |
| Offline worker | `public/sw.js` | Saves the app on the phone after the first visit, so it opens and works **without a signal** |

Every calculation runs on the phone. Offline, the app uses its built-in verified tariff (S.R.O. 279(I)/2026). When it is back online, it picks up any newer tariff the admin has published.

## Step 1: Publish on Cloudflare Pages (free)

1. Go to **dash.cloudflare.com** → **Workers & Pages** → **Create**.
2. Choose **Pages**, not Workers. If you see **"Continue to Pages"**, click it.
3. Choose **Connect to Git** and select **zeeshan4801/solar-faisla**. If it isn't listed, use **Configure GitHub** to give access.
4. Enter these build settings:
   - **Framework preset:** Vite, or None
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
5. **Environment variables** (optional, only once the Phase 7 admin setup is done):
   - `VITE_SUPABASE_URL` = `https://pcgbqatfmikkwgbdzmsc.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = your **publishable** key. Never use the secret key.

   Without these, the app works fully with its built-in tariff. Only the admin page needs them.
6. Click **Save and Deploy** and wait 1–2 minutes. You get a link such as **https://solar-faisla.pages.dev**.

After that, every `git push` updates the live site automatically. Opening a page address directly (for example `/calculator`) works because Cloudflare Pages serves the app for unknown paths.

## Step 2: Install on a phone

**Android (Chrome):**

1. Open the link.
2. Tap the **⋮** menu → **Install app** (or **Add to Home screen**).
3. The emerald Solar Faisla icon appears on the home screen and opens full-screen like an app.

**iPhone (Safari):**

1. Open the link.
2. Tap **Share** → **Add to Home Screen**.

**Test offline:** open the app once with a signal, then turn on airplane mode and open it again. The calculator, savings, report and guide should all work.

## Step 3: Final checks on the live site

- [ ] Home, Calculator, Quotations, Savings, Equipment, Rules, Report all open, in English and in Urdu
- [ ] Refreshing on `/calculator` works (no 404)
- [ ] Install from Chrome on Android; the icon looks right
- [ ] Airplane mode: the app still opens and calculates
- [ ] Report → Print / Save as PDF gives a correct PDF, in both languages
- [ ] If Supabase variables are set: the Rules page says "Loaded from the Solar Faisla database"

## How it was tested (in the cloud workspace, production build)

- The install file and all 3 icons are served (HTTP 200), and the maskable icon is present.
- The offline worker takes control of the page. After airplane mode, Calculator, Savings, Report and Equipment all open, and the chart and savings figures are correct (Rs 226,469 / 102,900 / 123,569).
- All 8 pages in English and Urdu at 360 px have no sideways scrolling and **0 serious accessibility problems** (axe WCAG 2 A/AA check).
  - One problem was found and fixed: wide tables that scroll sideways can now be reached with the keyboard.
- No console errors.
- 126 automated tests pass, plus 4 database end-to-end tests run separately.

## Known limits of version 1.0 (pilot)

- Only Peshawar (PESCO) and residential connections are supported.
- The **export rate** (about Rs 10–11) is from news reports and is marked **not verified** until an official figure is published (use the admin page).
- The **slab-system change** announced in Oct 2026 is not yet notified. When it is, publish the new tariff from the admin page.
- Monthly energy model: hour-by-hour use and cloudy days are not modelled.
- The solar data is PVGIS-ERA5, a weather-model dataset, so treat generation as a good first estimate.
- Planned later: **reading a bill from a photo**.
