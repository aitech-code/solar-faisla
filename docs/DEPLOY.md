# Phase 9: Going live and installing as an app

## What makes Solar Faisla an app

| Part | File | Purpose |
|---|---|---|
| App details | `public/manifest.webmanifest` | Name, emerald colour, full-screen ("standalone") and icons, so phones offer **"Install app" / "Add to Home screen"** |
| Icons | `public/icons/` | 192 and 512 px icons, a "maskable" icon for Android's round and squircle shapes, and an Apple icon |
| Offline worker | `public/sw.js` | Saves the app on the phone after the first visit, so it opens and works **without a signal** |

Every calculation runs on the phone. Offline, the app uses its built-in verified tariff (S.R.O. 279(I)/2026). When it is back online, it picks up any newer tariff the admin has published.

## Step 1: Publish on Cloudflare (free) — done

**Live link:** https://solar-faisla.aitech-code.workers.dev

How it is set up (Cloudflare Workers, static assets only):

- Cloudflare dashboard → **Workers & Pages** → project **solar-faisla**, connected to GitHub **aitech-code/solar-faisla**, branch `main`.
- Build command `npm run build`; deploy command `npx wrangler deploy`.
- `wrangler.jsonc` (in the repo root) keeps the `workers.dev` link switched on and serves the app for every page address, so refreshing `/calculator` works.
- Every `git push` to `main` rebuilds and updates the live site in about 1 minute.
- Optional, after the Phase 7 admin setup: add **Build variables** `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable key only, never the secret key). Without them the app works fully with its built-in tariff.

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

- [x] Home, Calculator, Quotations, Savings, Equipment, Rules, Report all open, in English and in Urdu (checked on the live site, 31 Oct 2026)
- [x] Opening `/calculator`, `/report` etc. directly works (no 404); manifest, icons and offline worker served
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

- 20 major cities (all DISCOs and K-Electric), residential connections only. The tariff is the same nationwide (S.R.O. 279(I)/2026: Annex-A-1 for XWDISCOs, Annex-C for K-Electric); solar output is per city from PVGIS (city-centre coordinates). Add a city: put it in `scripts/cities.json` and `src/data/cities.ts`, then run `npm run fetch:pvgis -- --only=<id>`.
- The **export rate** (about Rs 10–11) is from news reports and is marked **not verified** until an official figure is published (use the admin page).
- The **slab-system change** announced in Oct 2026 is not yet notified. When it is, publish the new tariff from the admin page.
- Monthly energy model: hour-by-hour use and cloudy days are not modelled.
- The solar data is PVGIS-ERA5, a weather-model dataset, so treat generation as a good first estimate.
- Planned later: **reading a bill from a photo**.
