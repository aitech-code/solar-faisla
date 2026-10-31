/*
  Run on your computer:  npm run fetch:pvgis
  One or a few cities:   npm run fetch:pvgis -- --only=lahore,karachi
  Downloads monthly solar output for each city in scripts/cities.json from PVGIS
  and saves:
    src/data/solar/<city>.json               (used by the app)
    scripts/pvgis-raw/<city>.json            (the untouched PVGIS answer, for checking)
    supabase/data/solar_resource_<city>.sql  (optional: to store it in Supabase)

  If the download keeps failing on your network, open the printed link in your
  browser, copy the whole page into scripts/pvgis-raw/<city>.json, then run:
    npm run fetch:pvgis -- --from-file
*/
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { DEFAULT_SETTINGS, buildPvcalcUrl, parsePvcalc, toSql } from './pvgis-lib.mjs'

const ATTEMPTS = 4
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const fromFile = process.argv.includes('--from-file')
// --only=lahore,karachi  → fetch just these cities (others are left untouched)
const onlyArg = process.argv.find((a) => a.startsWith('--only='))
const only = onlyArg ? new Set(onlyArg.slice(7).split(',').map((s) => s.trim()).filter(Boolean)) : null

async function fetchJson(url) {
  let lastError
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
      if (res.ok) return await res.json()
      const body = (await res.text()).slice(0, 300)
      lastError = new Error(`PVGIS answered HTTP ${res.status}: ${body}`)
      if (res.status !== 429 && res.status !== 529 && res.status < 500) throw lastError // our request is wrong: do not retry
    } catch (err) {
      lastError = err
      if (String(err?.message).startsWith('PVGIS answered HTTP 4')) throw err
    }
    if (attempt < ATTEMPTS) {
      const reason = lastError?.cause?.code ?? lastError?.name ?? lastError?.message
      console.log(`  Attempt ${attempt} failed (${reason}). Trying again in ${attempt * 5} s…`)
      await sleep(attempt * 5000)
    }
  }
  throw lastError
}

/** Copied browser text may include extra words around the JSON; keep only the {...} part. */
function extractJson(text) {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) throw new Error('no JSON found in the file')
  return text.slice(start, end + 1)
}

const allCities = JSON.parse(await readFile(new URL('./cities.json', import.meta.url), 'utf8'))
const cities = only ? allCities.filter((c) => only.has(c.id)) : allCities
if (only && cities.length !== only.size) console.log(`Unknown city id in --only. Known: ${allCities.map((c) => c.id).join(', ')}`)
await mkdir('scripts/pvgis-raw', { recursive: true })
await mkdir('src/data/solar', { recursive: true })
await mkdir('supabase/data', { recursive: true })

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
let failed = false

for (const city of cities) {
  const url = buildPvcalcUrl(city)
  const rawPath = `scripts/pvgis-raw/${city.id}.json`
  let json
  try {
    if (fromFile) {
      console.log(`\n${city.name}: reading ${rawPath} (saved from the browser)`)
      json = JSON.parse(extractJson(await readFile(rawPath, 'utf8')))
    } else {
      console.log(`\n${city.name}: asking PVGIS…\n  ${url}`)
      json = await fetchJson(url)
      await writeFile(rawPath, JSON.stringify(json, null, 2))
    }
  } catch (err) {
    failed = true
    console.error(`\n  Could not get data for ${city.name}: ${err?.cause?.code ?? err?.message ?? err}`)
    if (fromFile) {
      console.error(`  Check that ${rawPath} exists and contains the page PVGIS showed (it starts with "{").`)
    } else {
      console.error('  Your network may be blocking this request. Backup method:')
      console.error('   1. Open this link in Chrome:')
      console.error(`      ${url}`)
      console.error('   2. Press Ctrl + A, then Ctrl + C to copy everything on the page.')
      console.error(`   3. In VS Code create the file ${rawPath}, paste (Ctrl + V) and save (Ctrl + S).`)
      console.error('   4. Run:  npm run fetch:pvgis -- --from-file')
    }
    continue
  }

  // Note: in --from-file mode the request URL is still recorded, so the source stays traceable.
  const record = parsePvcalc(json, city, DEFAULT_SETTINGS, url, new Date().toISOString())
  await writeFile(`src/data/solar/${city.id}.json`, JSON.stringify(record, null, 2) + '\n')
  await writeFile(`supabase/data/solar_resource_${city.id}.sql`, toSql(record))

  console.log(`  Radiation database: ${record.radiationDatabase ?? 'not stated'}`)
  console.log(`  Best tilt: ${record.tiltDeg}°, direction (0 = south): ${record.azimuthDeg}°`)
  console.log('  kWh produced by 1 kWp, per month:')
  record.monthlyKWhPerKWp.forEach((v, i) => console.log(`    ${MONTHS[i]}  ${v}`))
  console.log(`  Year total: ${record.annualKWhPerKWp} kWh per kWp`)
  console.log(`  Saved src/data/solar/${city.id}.json`)
}
if (failed) {
  process.exitCode = 1
  console.log('\nFinished with errors (see above). The app data was NOT changed for the failed city.')
} else {
  console.log('\nDone.')
}
