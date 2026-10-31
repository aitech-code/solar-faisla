# Phase 7: Equipment guide, rules page and admin

## New pages

| Page | What it shows |
|---|---|
| **/equipment** | Equipment guide in English and Urdu: panels, inverters, batteries, structure and safety, and a "before you sign" checklist. No brands are recommended. NEPRA rules are quoted with their regulation numbers (9(4), 9(5), 2(1)(v)). |
| **/rules** | Every rate and rule the app uses: the full residential tariff table, the export rate, the main NEPRA 2026 rules and the solar data source. Each shows its source and whether it is **verified**. |
| **/admin** | Administrator only. You can publish a new tariff version or an official export rate **without changing code**. |

## How the tariff now reaches users

1. The app starts with its **built-in** tariff (S.R.O. 279(I)/2026, verified).
2. If the database is connected, the app asks Supabase for the **published** PESCO residential tariff effective today, newest first.
3. The answer is checked by the same rules as the admin editor: slab order, an open-ended last slab, and rates between 0.01 and 200. **If anything is wrong or missing, the app keeps the built-in tariff.** It never calculates with broken data.
4. The export rate works the same way. If no official figure is published, the built-in Rs 10 news figure is used and marked **"Not verified"**.

## One-time setup

### Step 1: Load the official data into Supabase

1. Open Supabase → **SQL Editor** → **New query**.
2. Paste in all of `supabase/data/reference_2026.sql` and click **Run**. It is safe to run again.

This adds the S.R.O. 279 tariff (published and verified) and the NEPRA 2026 rule. The NEPRA rule has no export figure yet, because none is official.

### Step 2: Connect the app to the database

1. Copy `.env.example` to a new file called `.env.local`.
2. Fill in two values from Supabase → Project Settings:

```
VITE_SUPABASE_URL=https://pcgbqatfmikkwgbdzmsc.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...   (Project Settings → API Keys)
```

Use only the **publishable** key. The app refuses a secret key.

### Step 3: Create your admin account

1. In Supabase, go to **Authentication** → **Users** → **Add user** → **Create new user**. Enter your email and a strong password, and tick **Auto confirm**.
2. In the SQL Editor, run:

```sql
insert into public.admin_users (user_id)
select id from auth.users where email = 'YOUR-EMAIL-HERE';
```

3. Turn off public sign-up: **Authentication** → **Sign In / Providers** → disable **Allow new users to sign up**.

## Publishing a new tariff (e.g. when the slab change is notified)

1. Open **/admin**, sign in, and go to **Residential tariff**. Click **New version**, which starts from the tariff currently in use.
2. Enter:
   - the version name (the S.R.O. number)
   - the effective date
   - the source title and date
   - where in the document the rates are
3. Edit the rates.
4. Check the line that shows a **250-unit example bill**.
5. Tick **"I checked every rate"** only after comparing every rate with the official PDF.
6. Click **Save as draft**. The public does not see drafts.
7. Click **Publish**. Older published versions are marked **superseded**.

## Security

- The database allows tariff and rule changes **only** for users in `admin_users`. This was tested in Phase 3, and again here against a real PostgREST server: a normal signed-in user is refused.
- Admins still **cannot** read customers' projects.
- The admin code, including the Supabase login library, is a separate download that only `/admin` loads.

## Tests

- **127 tests** in total:
  - tariff validation: 9 kinds of broken tariff are all rejected
  - the seed SQL matches the built-in tariff exactly
  - loading from the database falls back safely on errors
  - the admin draft round-trip, including the announced slab change (protected up to 250 units)
  - the equipment guide: English and Urdu match, the regulation numbers are the same, and no brands are named
- **End-to-end test** (`src/admin/admin.integration.test.ts`): run against a real PostgREST server and PostgreSQL with the Phase 3 security rules. It checks that:
  - a draft is invisible to the public
  - publishing replaces the tariff the app uses
  - an export rate entered by the admin reaches the app
  - a normal user is refused

  It is skipped in a normal `npm test`.
- **Browser, 360 px, English and Urdu:**
  - the Rules page loads its data from the database
  - Equipment and Rules have no sideways overflow
  - the Urdu unit ranges read correctly
  - the admin login form appears
  - Savings gives the same results with the database tariff
  - no errors
