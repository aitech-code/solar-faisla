# Phase 3 — Database and security

## What was added

| File | What it does |
|---|---|
| `supabase/migrations/20261030000001_initial_schema.sql` | Creates 12 tables and turns on Row Level Security. It also adds PESCO and Peshawar as reference names. |
| `supabase/tests/rls_tests.sql` | 40+ security and data-rule checks. They run inside a transaction that is rolled back, so nothing is kept. |
| `src/lib/supabaseConfig.ts` (+ test) | Reads `.env.local` and refuses a secret key if one is pasted by mistake. |
| `.env.example` | Template for your Supabase URL and publishable key. |

## Who can see what

| Who | Reference data (tariffs, rules, equipment, solar data) | Customer data (projects, bills, quotations) |
|---|---|---|
| Visitor (not signed in) | Published / verified rows only | Nothing |
| Signed-in user | Published / verified rows only | Only their own rows |
| Admin | All rows; can add and edit | **Not** other users' rows |

No real tariff, regulation or equipment values are in the database yet. They will be entered in Phase 7 from official documents, with the source and date recorded. Until then, the test data is fictional and is deleted automatically at the end of each test run.

## Steps in Supabase

### Step 1: Create the tables

1. Supabase → project **solar-faisla** → **SQL Editor** (the `>_` icon on the left) → **New query**.
2. In VS Code, open `supabase/migrations/20261030000001_initial_schema.sql`. Press **Ctrl + A**, then **Ctrl + C**.
3. Paste it into Supabase with **Ctrl + V**, then click **Run**.
4. Expected result: **Success. No rows returned**.
5. Run it **once only**. If you see `relation "admin_users" already exists`, it has already run, and that is fine.

### Step 2: Run the security tests

1. In the SQL Editor, click **New query**.
2. Copy all of `supabase/tests/rls_tests.sql` and paste it in. Click **Run**.
3. Expected result: a notice saying **ALL TESTS PASSED**. If it doesn't appear in the Results tab, look in the Messages tab.
4. If you see a message starting with `FAIL:`, stop and send a screenshot.

### Step 3: Check the tables

1. Open **Table Editor**. You should see 12 tables.
2. `discos` should have 1 row (PESCO) and `cities` 1 row (Peshawar). Every other table should be empty.

## How it was tested (in the cloud workspace, PostgreSQL 16)

- The migration and all RLS tests pass.
- Six deliberate security breaks were introduced one at a time, and the tests caught every one:
  - a project policy opened to everyone
  - visitors given read access to projects
  - another user able to add bills to someone's project
  - draft tariffs shown to the public
  - normal users able to edit equipment
  - the bill-month rule removed
- `npm test`: 21 tests pass. Lint and type check are clean.

Not yet tested: running the files on your Supabase project (Steps 1–2 above).
