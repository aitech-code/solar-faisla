-- =====================================================================
-- Solar Faisla: security (RLS) and constraint tests
-- Run AFTER the migration. Everything happens inside one transaction that
-- is ROLLED BACK at the end, so no test user or test row is ever kept.
--
-- Success: the last message says "ALL TESTS PASSED".
-- Failure: you get an error that starts with "FAIL:".
-- All test data below is FICTIONAL.
-- =====================================================================

begin;

-- ---------- Fictional test users and reference rows ----------
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'test-admin@example.invalid'),
  ('22222222-2222-4222-8222-222222222222', 'test-user-a@example.invalid'),
  ('33333333-3333-4333-8333-333333333333', 'test-user-b@example.invalid');
insert into public.admin_users (user_id) values ('11111111-1111-4111-8111-111111111111');

insert into public.tariff_rules (id, disco_code, category, version_label, components, effective_from, status, is_fictional) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'PESCO', 'residential', 'TEST published (fictional)', '{"demo": true}', '2026-01-01', 'published', true),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'PESCO', 'residential', 'TEST draft (fictional)',     '{"demo": true}', '2026-07-01', 'draft',     true);
insert into public.regulatory_rules (id, name, regime, effective_from, status, is_fictional) values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'TEST published rule (fictional)', 'net_billing', '2026-02-09', 'published', true),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'TEST draft rule (fictional)',     'no_export',   '2026-06-01', 'draft',     true);
insert into public.equipment_catalog (id, equipment_type, brand, model, verification_status, verified_at, datasheet_url, is_fictional) values
  ('cccccccc-0000-4000-8000-000000000001', 'panel', 'TestBrand', 'VERIFIED-1', 'verified', now(), 'https://example.invalid/ds.pdf', false),
  ('cccccccc-0000-4000-8000-000000000002', 'panel', 'TestBrand', 'UNVERIFIED-1', 'unverified', null, null, true);

-- =====================================================================
-- A. PUBLIC VISITOR (anon)
-- =====================================================================
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

do $$
declare n integer;
begin
  -- A1 reference lists are readable
  select count(*) into n from public.discos where code = 'PESCO';
  if n <> 1 then raise exception 'FAIL: A1 anon should see PESCO'; end if;
  select count(*) into n from public.cities where name_en = 'Peshawar';
  if n <> 1 then raise exception 'FAIL: A1 anon should see Peshawar'; end if;

  -- A2 published tariff/rule visible, drafts hidden
  select count(*) into n from public.tariff_rules where is_fictional;
  if n <> 1 then raise exception 'FAIL: A2 anon should see 1 published test tariff, saw %', n; end if;
  if exists (select 1 from public.tariff_rules where status = 'draft') then
    raise exception 'FAIL: A2 anon can see a draft tariff'; end if;
  if exists (select 1 from public.regulatory_rules where status = 'draft') then
    raise exception 'FAIL: A2 anon can see a draft regulatory rule'; end if;

  -- A3 only verified equipment
  if exists (select 1 from public.equipment_catalog where verification_status <> 'verified') then
    raise exception 'FAIL: A3 anon can see unverified equipment'; end if;
  select count(*) into n from public.equipment_catalog;
  if n <> 1 then raise exception 'FAIL: A3 anon should see 1 verified item, saw %', n; end if;

  -- A4 no access at all to customer data or the admin list
  begin perform 1 from public.solar_projects;    raise exception 'FAIL: A4 anon can read solar_projects';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.electricity_bills; raise exception 'FAIL: A4 anon can read electricity_bills';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.quotations;        raise exception 'FAIL: A4 anon can read quotations';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.quotation_items;   raise exception 'FAIL: A4 anon can read quotation_items';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.project_scenarios; raise exception 'FAIL: A4 anon can read project_scenarios';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.admin_users;       raise exception 'FAIL: A4 anon can read admin_users';
  exception when insufficient_privilege then null; end;

  -- A5 cannot write reference data
  begin
    insert into public.tariff_rules (disco_code, category, version_label, components, effective_from)
    values ('PESCO', 'residential', 'hack', '{}', '2026-01-01');
    raise exception 'FAIL: A5 anon inserted a tariff';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.solar_projects (owner_id, name) values ('22222222-2222-4222-8222-222222222222', 'hack');
    raise exception 'FAIL: A5 anon inserted a project';
  exception when insufficient_privilege then null; end;
end $$;

-- =====================================================================
-- B. USER A creates a full project (all owner_id values filled automatically)
-- =====================================================================
reset role;
set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated","sub":"22222222-2222-4222-8222-222222222222"}';

insert into public.solar_projects (id, name, disco_code, sanctioned_load_kw)
  values ('dddddddd-0000-4000-8000-000000000001', 'TEST house A (fictional)', 'PESCO', 5);
insert into public.electricity_bills (project_id, bill_month, units_kwh, amount_pkr)
  values ('dddddddd-0000-4000-8000-000000000001', '2026-06-01', 450, 1);
insert into public.quotations (id, project_id, installer_name, total_pkr)
  values ('eeeeeeee-0000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-000000000001', 'TEST installer (fictional)', 1);
insert into public.quotation_items (quotation_id, item_type, quantity, equipment_id)
  values ('eeeeeeee-0000-4000-8000-000000000001', 'panel', 10, 'cccccccc-0000-4000-8000-000000000001');
insert into public.project_scenarios (project_id, name, inputs)
  values ('dddddddd-0000-4000-8000-000000000001', 'TEST scenario', '{"kWp": 5}');

do $$
declare n integer;
begin
  -- B1 owner_id was set to user A automatically
  select count(*) into n from public.solar_projects where owner_id = '22222222-2222-4222-8222-222222222222';
  if n <> 1 then raise exception 'FAIL: B1 project owner_id not set automatically'; end if;
  select count(*) into n from public.quotation_items where owner_id = '22222222-2222-4222-8222-222222222222';
  if n <> 1 then raise exception 'FAIL: B1 item owner_id not set automatically'; end if;

  -- B2 user A cannot hand a project to someone else
  begin
    update public.solar_projects set owner_id = '33333333-3333-4333-8333-333333333333'
    where id = 'dddddddd-0000-4000-8000-000000000001';
    raise exception 'FAIL: B2 user A moved a project to user B';
  exception when insufficient_privilege then null; end;

  -- B3 normal users cannot write reference data
  begin
    insert into public.tariff_rules (disco_code, category, version_label, components, effective_from)
    values ('PESCO', 'residential', 'hack', '{}', '2026-01-01');
    raise exception 'FAIL: B3 normal user inserted a tariff';
  exception when insufficient_privilege then null; end;
  update public.equipment_catalog set brand = 'hacked';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: B3 normal user changed equipment'; end if;

  -- B4 normal user is not an admin
  if public.is_admin() then raise exception 'FAIL: B4 user A reported as admin'; end if;
end $$;

-- =====================================================================
-- C. USER B cannot see or touch user A's data
-- =====================================================================
set local request.jwt.claims = '{"role":"authenticated","sub":"33333333-3333-4333-8333-333333333333"}';

do $$
declare n integer;
begin
  -- C1 sees nothing
  select (select count(*) from public.solar_projects) + (select count(*) from public.electricity_bills)
       + (select count(*) from public.quotations) + (select count(*) from public.quotation_items)
       + (select count(*) from public.project_scenarios) into n;
  if n <> 0 then raise exception 'FAIL: C1 user B can see % of user A''s rows', n; end if;

  -- C2 update / delete do nothing
  update public.solar_projects set name = 'hacked';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: C2 user B updated user A''s project'; end if;
  delete from public.quotations;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: C2 user B deleted user A''s quotation'; end if;

  -- C3 cannot attach rows to user A's project or quotation
  begin
    insert into public.electricity_bills (project_id, bill_month, units_kwh)
    values ('dddddddd-0000-4000-8000-000000000001', '2026-07-01', 1);
    raise exception 'FAIL: C3 user B added a bill to user A''s project';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.quotation_items (quotation_id, item_type)
    values ('eeeeeeee-0000-4000-8000-000000000001', 'other');
    raise exception 'FAIL: C3 user B added an item to user A''s quotation';
  exception when insufficient_privilege then null; end;

  -- C4 cannot create rows that claim to belong to user A
  begin
    insert into public.solar_projects (owner_id, name) values ('22222222-2222-4222-8222-222222222222', 'fake');
    raise exception 'FAIL: C4 user B created a project owned by user A';
  exception when insufficient_privilege then null; end;
end $$;

-- =====================================================================
-- D. ADMIN: may edit reference data, but CANNOT read customer projects
-- =====================================================================
set local request.jwt.claims = '{"role":"authenticated","sub":"11111111-1111-4111-8111-111111111111"}';

do $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'FAIL: D1 admin not recognised'; end if;

  select count(*) into n from public.tariff_rules where is_fictional;
  if n <> 2 then raise exception 'FAIL: D2 admin should see draft + published (2), saw %', n; end if;
  select count(*) into n from public.equipment_catalog;
  if n <> 2 then raise exception 'FAIL: D2 admin should see unverified equipment too, saw %', n; end if;

  insert into public.regulatory_rules (name, regime, effective_from, is_fictional)
  values ('TEST admin insert (fictional)', 'no_export', '2026-08-01', true);
  update public.tariff_rules set status = 'superseded' where id = 'aaaaaaaa-0000-4000-8000-000000000001';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: D3 admin could not update a tariff'; end if;

  select count(*) into n from public.solar_projects;
  if n <> 0 then raise exception 'FAIL: D4 admin can read customer projects'; end if;
end $$;

-- Superseded versions stay readable by the public (for old saved results)
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  if not exists (select 1 from public.tariff_rules where id = 'aaaaaaaa-0000-4000-8000-000000000001') then
    raise exception 'FAIL: D5 superseded tariff hidden from public';
  end if;
end $$;

-- =====================================================================
-- E. DATA RULES (constraints) — run as user A
-- =====================================================================
reset role;
set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated","sub":"22222222-2222-4222-8222-222222222222"}';

do $$
begin
  begin
    insert into public.electricity_bills (project_id, bill_month, units_kwh)
    values ('dddddddd-0000-4000-8000-000000000001', '2026-08-01', -5);
    raise exception 'FAIL: E1 negative units accepted';
  exception when check_violation then null; end;

  begin
    insert into public.electricity_bills (project_id, bill_month, units_kwh)
    values ('dddddddd-0000-4000-8000-000000000001', '2026-08-15', 100);
    raise exception 'FAIL: E2 bill month not on the 1st accepted';
  exception when check_violation then null; end;

  begin
    insert into public.electricity_bills (project_id, bill_month, units_kwh)
    values ('dddddddd-0000-4000-8000-000000000001', '2026-06-01', 100);
    raise exception 'FAIL: E3 two bills for the same month accepted';
  exception when unique_violation then null; end;

  begin
    insert into public.electricity_bills (project_id, bill_month, units_kwh, file_path)
    values ('dddddddd-0000-4000-8000-000000000001', '2026-09-01', 100, '33333333-3333-4333-8333-333333333333/bill.jpg');
    raise exception 'FAIL: E4 file path in another user''s folder accepted';
  exception when check_violation then null; end;

  begin
    insert into public.quotations (project_id, installer_name, quote_date, valid_until)
    values ('dddddddd-0000-4000-8000-000000000001', 'X', '2026-06-10', '2026-06-01');
    raise exception 'FAIL: E5 quotation valid_until before quote_date accepted';
  exception when check_violation then null; end;

  begin
    insert into public.solar_projects (name, sanctioned_load_kw) values ('X', 0);
    raise exception 'FAIL: E6 zero sanctioned load accepted';
  exception when check_violation then null; end;

  begin
    insert into public.quotation_items (quotation_id, item_type, rating_value)
    values ('eeeeeeee-0000-4000-8000-000000000001', 'panel', 550);
    raise exception 'FAIL: E7 rating without unit accepted';
  exception when check_violation then null; end;
end $$;

-- Reference-data rules (as the database owner, so only constraints are tested)
reset role;
do $$
begin
  begin
    insert into public.tariff_rules (disco_code, category, version_label, components, effective_from, verification_status)
    values ('PESCO', 'residential', 'X', '{}', '2026-01-01', 'verified');
    raise exception 'FAIL: E8 verified tariff without source/date accepted';
  exception when check_violation then null; end;

  begin
    insert into public.tariff_rules (disco_code, category, version_label, components, effective_from, effective_to)
    values ('PESCO', 'residential', 'X', '{}', '2026-06-01', '2026-01-01');
    raise exception 'FAIL: E9 effective_to before effective_from accepted';
  exception when check_violation then null; end;

  begin
    insert into public.tariff_rules (disco_code, category, version_label, components, effective_from,
                                     verification_status, verified_at, source_title, source_document_date, is_fictional)
    values ('PESCO', 'residential', 'X', '{}', '2026-01-01', 'verified', now(), 'Some title', '2026-01-01', true);
    raise exception 'FAIL: E10 fictional data marked verified accepted';
  exception when check_violation then null; end;

  begin
    insert into public.tariff_rules (disco_code, category, version_label, components, effective_from)
    values ('PESCO', 'commercial', 'X', '{}', '2026-01-01');
    raise exception 'FAIL: E11 non-residential category accepted in v1';
  exception when check_violation then null; end;

  begin
    insert into public.solar_resource (city_id, monthly_kwh_per_kwp, tilt_deg, azimuth_deg, system_loss_pct, data_source, fetched_at)
    select id, array[1,2,3,4,5,6,7,8,9,10,11]::numeric[], 30, 0, 14, 'TEST', now() from public.cities limit 1;
    raise exception 'FAIL: E12 solar data with 11 months accepted';
  exception when check_violation then null; end;

  begin
    insert into public.solar_resource (city_id, monthly_kwh_per_kwp, tilt_deg, azimuth_deg, system_loss_pct, data_source, fetched_at)
    select id, array[1,2,3,4,5,6,7,8,9,10,11,-1]::numeric[], 30, 0, 14, 'TEST', now() from public.cities limit 1;
    raise exception 'FAIL: E13 negative solar value accepted';
  exception when check_violation then null; end;

  begin
    insert into public.equipment_catalog (equipment_type, brand, model, verification_status, verified_at)
    values ('panel', 'B', 'M', 'verified', now());
    raise exception 'FAIL: E14 verified equipment without datasheet accepted';
  exception when check_violation then null; end;
end $$;

-- =====================================================================
-- F. Deleting a project removes all its child rows (user A)
-- =====================================================================
set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated","sub":"22222222-2222-4222-8222-222222222222"}';
delete from public.solar_projects where id = 'dddddddd-0000-4000-8000-000000000001';
reset role;
do $$
declare n integer;
begin
  select (select count(*) from public.electricity_bills) + (select count(*) from public.quotations)
       + (select count(*) from public.quotation_items) + (select count(*) from public.project_scenarios) into n;
  if n <> 0 then raise exception 'FAIL: F1 % child rows left after deleting the project', n; end if;
  raise notice 'ALL TESTS PASSED';
end $$;

-- Shown as a result row (Supabase's SQL Editor does not display notices).
select 'ALL TESTS PASSED' as result;

rollback;
