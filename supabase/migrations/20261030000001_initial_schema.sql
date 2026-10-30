-- =====================================================================
-- Solar Faisla: initial database schema + security (Row Level Security)
-- Run ONCE in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
--
-- Who can do what:
--   Public visitors (anon)      read reference data only: discos, cities, solar data,
--                               PUBLISHED tariff/regulation versions and VERIFIED equipment.
--                               They cannot read or write any customer data.
--   Signed-in users             the same, PLUS full control of their OWN projects,
--                               bills, quotations, quotation items and scenarios.
--                               They can never see another user's rows.
--   Administrators              users listed in public.admin_users (added manually,
--                               see the bottom). They may edit reference data, but
--                               they still CANNOT read customers' projects.
--
-- This file contains NO tariff, regulation or equipment data. Real values are
-- entered later from official documents (Phase 7), with source and date.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. Administrators
-- ---------------------------------------------------------------------
create table public.admin_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- SECURITY DEFINER lets policies check admin_users without exposing that table.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users where user_id = (select auth.uid())
  );
$$;

-- =====================================================================
-- REFERENCE DATA (public read, admin write)
-- =====================================================================

-- 2. discos: electricity distribution companies
create table public.discos (
  code       text primary key check (code ~ '^[A-Z]{3,10}$'),
  name_en    text not null check (char_length(btrim(name_en)) between 2 and 150),
  name_ur    text not null check (char_length(btrim(name_ur)) between 2 and 150),
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger discos_set_updated_at before update on public.discos
  for each row execute function public.set_updated_at();

-- 3. cities
create table public.cities (
  id         uuid primary key default gen_random_uuid(),
  name_en    text not null check (char_length(btrim(name_en)) between 2 and 100),
  name_ur    text not null check (char_length(btrim(name_ur)) between 2 and 100),
  province   text not null check (char_length(btrim(province)) between 2 and 60),
  disco_code text not null references public.discos (code),
  latitude   numeric(8, 5) check (latitude between 23 and 38),     -- Pakistan's range
  longitude  numeric(8, 5) check (longitude between 60 and 78),
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cities_lat_lng_together check ((latitude is null) = (longitude is null))
);
create unique index cities_name_en_unique on public.cities (lower(btrim(name_en)));
create index cities_disco_idx on public.cities (disco_code);
create trigger cities_set_updated_at before update on public.cities
  for each row execute function public.set_updated_at();

-- Shared check: an array of exactly 12 non-negative monthly numbers.
create or replace function public.is_valid_monthly_array(vals numeric[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select vals is not null
     and array_length(vals, 1) = 12
     and array_ndims(vals) = 1
     and not exists (select 1 from unnest(vals) v where v is null or v < 0);
$$;

-- 4. solar_resource: monthly kWh produced per installed kWp, per city (from PVGIS, Phase 4)
create table public.solar_resource (
  id                   uuid primary key default gen_random_uuid(),
  city_id              uuid not null references public.cities (id) on delete cascade,
  monthly_kwh_per_kwp  numeric(7, 2)[] not null check (public.is_valid_monthly_array(monthly_kwh_per_kwp)),
  tilt_deg             numeric(4, 1) not null check (tilt_deg between 0 and 90),
  azimuth_deg          numeric(5, 1) not null check (azimuth_deg between -180 and 180),
  system_loss_pct      numeric(4, 1) not null check (system_loss_pct between 0 and 50),
  data_source          text not null check (char_length(btrim(data_source)) between 3 and 300),
  source_url           text check (source_url ~ '^https://'),
  fetched_at           timestamptz not null,
  status               text not null default 'draft' check (status in ('draft', 'published', 'superseded')),
  is_fictional         boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index solar_resource_city_idx on public.solar_resource (city_id, status);
create trigger solar_resource_set_updated_at before update on public.solar_resource
  for each row execute function public.set_updated_at();

-- 5. tariff_rules: versioned electricity tariffs
create table public.tariff_rules (
  id                    uuid primary key default gen_random_uuid(),
  disco_code            text not null references public.discos (code),
  category              text not null check (category in ('residential')),   -- v1: residential only
  version_label         text not null check (char_length(btrim(version_label)) between 2 and 100),
  -- Tariff slabs, fixed charges, taxes. Its exact shape is checked by the app (Phase 6).
  components            jsonb not null check (jsonb_typeof(components) = 'object'),
  effective_from        date not null,
  effective_to          date,
  source_title          text check (char_length(btrim(source_title)) between 3 and 300),
  source_url            text check (source_url ~ '^https://'),
  source_document_date  date,
  status                text not null default 'draft' check (status in ('draft', 'published', 'superseded')),
  verification_status   text not null default 'unverified' check (verification_status in ('unverified', 'verified')),
  verified_at           timestamptz,
  verified_by           uuid references auth.users (id) on delete set null,
  notes                 text check (char_length(notes) <= 2000),
  is_fictional          boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint tariff_dates_order check (effective_to is null or effective_to > effective_from),
  constraint tariff_verified_needs_source check (
    verification_status = 'unverified'
    or (verified_at is not null and source_title is not null and source_document_date is not null)
  ),
  constraint tariff_fictional_never_verified check (not (is_fictional and verification_status = 'verified'))
);
create index tariff_rules_lookup_idx on public.tariff_rules (disco_code, category, effective_from);
create trigger tariff_rules_set_updated_at before update on public.tariff_rules
  for each row execute function public.set_updated_at();

-- 6. regulatory_rules: versioned net-metering / net-billing rules
create table public.regulatory_rules (
  id                        uuid primary key default gen_random_uuid(),
  name                      text not null check (char_length(btrim(name)) between 3 and 200),
  regime                    text not null check (regime in ('net_billing', 'legacy_net_metering', 'no_export')),
  -- How exported units are paid, e.g. a fixed Rs/kWh or "national average purchase price".
  export_rate_basis         text check (char_length(btrim(export_rate_basis)) between 2 and 300),
  export_rate_pkr_per_kwh   numeric(8, 2) check (export_rate_pkr_per_kwh >= 0),
  agreement_years           smallint check (agreement_years between 1 and 30),
  max_system_vs_sanctioned  numeric(5, 2) check (max_system_vs_sanctioned > 0 and max_system_vs_sanctioned <= 5),
  transformer_cap_pct       numeric(5, 2) check (transformer_cap_pct > 0 and transformer_cap_pct <= 100),
  settlement_rule           text check (char_length(settlement_rule) <= 2000),
  applies_to                text check (char_length(applies_to) <= 1000),
  effective_from            date not null,
  effective_to              date,
  source_title              text check (char_length(btrim(source_title)) between 3 and 300),
  source_url                text check (source_url ~ '^https://'),
  source_document_date      date,
  status                    text not null default 'draft' check (status in ('draft', 'published', 'superseded')),
  verification_status       text not null default 'unverified' check (verification_status in ('unverified', 'verified')),
  verified_at               timestamptz,
  verified_by               uuid references auth.users (id) on delete set null,
  notes                     text check (char_length(notes) <= 4000),
  is_fictional              boolean not null default false,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  constraint regulatory_dates_order check (effective_to is null or effective_to > effective_from),
  constraint regulatory_verified_needs_source check (
    verification_status = 'unverified'
    or (verified_at is not null and source_title is not null and source_document_date is not null)
  ),
  constraint regulatory_fictional_never_verified check (not (is_fictional and verification_status = 'verified'))
);
create index regulatory_rules_lookup_idx on public.regulatory_rules (regime, effective_from);
create trigger regulatory_rules_set_updated_at before update on public.regulatory_rules
  for each row execute function public.set_updated_at();

-- 7. equipment_catalog: datasheet specs (panels, inverters, batteries)
create table public.equipment_catalog (
  id                        uuid primary key default gen_random_uuid(),
  equipment_type            text not null check (equipment_type in ('panel', 'inverter', 'battery', 'structure', 'other')),
  brand                     text not null check (char_length(btrim(brand)) between 1 and 100),
  model                     text not null check (char_length(btrim(model)) between 1 and 150),
  rated_power_w             numeric(9, 1) check (rated_power_w > 0 and rated_power_w <= 1000000),
  efficiency_pct            numeric(5, 2) check (efficiency_pct > 0 and efficiency_pct <= 100),
  usable_capacity_kwh       numeric(7, 2) check (usable_capacity_kwh > 0 and usable_capacity_kwh <= 1000),
  product_warranty_years    smallint check (product_warranty_years between 0 and 40),
  performance_warranty_years smallint check (performance_warranty_years between 0 and 40),
  specs                     jsonb not null default '{}' check (jsonb_typeof(specs) = 'object'),
  datasheet_url             text check (datasheet_url ~ '^https://'),
  verification_status       text not null default 'unverified' check (verification_status in ('unverified', 'verified')),
  verified_at               timestamptz,
  verified_by               uuid references auth.users (id) on delete set null,
  is_fictional              boolean not null default false,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  constraint equipment_verified_needs_source check (
    verification_status = 'unverified' or (verified_at is not null and datasheet_url is not null)
  ),
  constraint equipment_fictional_never_verified check (not (is_fictional and verification_status = 'verified'))
);
create unique index equipment_brand_model_unique
  on public.equipment_catalog (equipment_type, lower(btrim(brand)), lower(btrim(model)));
create trigger equipment_catalog_set_updated_at before update on public.equipment_catalog
  for each row execute function public.set_updated_at();

-- =====================================================================
-- CUSTOMER DATA (owner only)
-- Every row stores owner_id. It is filled in automatically from the
-- signed-in user, and the policies below allow access only when
-- owner_id = the signed-in user AND the parent row is theirs too.
-- =====================================================================

-- 8. solar_projects
create table public.solar_projects (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name                text not null check (char_length(btrim(name)) between 1 and 120),
  city_id             uuid references public.cities (id) on delete set null,
  disco_code          text references public.discos (code),
  category            text not null default 'residential' check (category in ('residential')),
  connection_phase    text check (connection_phase in ('single', 'three')),
  sanctioned_load_kw  numeric(7, 2) check (sanctioned_load_kw > 0 and sanctioned_load_kw <= 500),
  roof_area_m2        numeric(8, 2) check (roof_area_m2 > 0 and roof_area_m2 <= 10000),
  shading_pct         numeric(5, 2) check (shading_pct between 0 and 100),
  preferences         jsonb not null default '{}' check (jsonb_typeof(preferences) = 'object'),
  notes               text check (char_length(notes) <= 4000),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index solar_projects_owner_idx on public.solar_projects (owner_id);
create trigger solar_projects_set_updated_at before update on public.solar_projects
  for each row execute function public.set_updated_at();

-- 9. electricity_bills: one row per month per project
create table public.electricity_bills (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.solar_projects (id) on delete cascade,
  owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bill_month    date not null check (extract(day from bill_month) = 1),   -- always the 1st of the month
  units_kwh     numeric(9, 1) not null check (units_kwh >= 0 and units_kwh <= 100000),
  amount_pkr    numeric(12, 2) check (amount_pkr >= 0 and amount_pkr <= 100000000),
  is_estimated  boolean not null default false,
  -- Optional private file (storage bucket comes with uploads in a later phase).
  file_path     text check (file_path is null or file_path like owner_id::text || '/%'),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint bills_one_per_month unique (project_id, bill_month)
);
create index electricity_bills_owner_idx on public.electricity_bills (owner_id);
create trigger electricity_bills_set_updated_at before update on public.electricity_bills
  for each row execute function public.set_updated_at();

-- 10. quotations
create table public.quotations (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references public.solar_projects (id) on delete cascade,
  owner_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  installer_name  text not null check (char_length(btrim(installer_name)) between 1 and 150),
  quote_date      date,
  valid_until     date,
  total_pkr       numeric(12, 2) check (total_pkr >= 0 and total_pkr <= 1000000000),
  notes           text check (char_length(notes) <= 4000),
  file_path       text check (file_path is null or file_path like owner_id::text || '/%'),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint quotation_validity_order check (valid_until is null or quote_date is null or valid_until >= quote_date)
);
create index quotations_project_idx on public.quotations (project_id);
create index quotations_owner_idx on public.quotations (owner_id);
create trigger quotations_set_updated_at before update on public.quotations
  for each row execute function public.set_updated_at();

-- 11. quotation_items: line items of a quotation
create table public.quotation_items (
  id               uuid primary key default gen_random_uuid(),
  quotation_id     uuid not null references public.quotations (id) on delete cascade,
  owner_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_type        text not null check (item_type in ('panel', 'inverter', 'battery', 'structure',
                                                      'cabling', 'protection', 'earthing', 'net_metering',
                                                      'installation', 'transport', 'other')),
  brand            text check (char_length(brand) <= 100),
  model            text check (char_length(model) <= 150),
  quantity         numeric(9, 2) check (quantity > 0 and quantity <= 100000),
  rating_value     numeric(10, 2) check (rating_value >= 0),
  rating_unit      text check (rating_unit in ('W', 'kW', 'kWh', 'Ah', 'V', 'mm2', 'm', 'other')),
  warranty_years   numeric(4, 1) check (warranty_years between 0 and 40),
  unit_price_pkr   numeric(12, 2) check (unit_price_pkr >= 0),
  line_total_pkr   numeric(12, 2) check (line_total_pkr >= 0),
  equipment_id     uuid references public.equipment_catalog (id) on delete set null,
  notes            text check (char_length(notes) <= 1000),
  sort_order       smallint not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint item_rating_needs_unit check ((rating_value is null) = (rating_unit is null))
);
create index quotation_items_quotation_idx on public.quotation_items (quotation_id);
create index quotation_items_owner_idx on public.quotation_items (owner_id);
create trigger quotation_items_set_updated_at before update on public.quotation_items
  for each row execute function public.set_updated_at();

-- 12. project_scenarios: saved what-if calculations (inputs + the rule versions used)
create table public.project_scenarios (
  id                  uuid primary key default gen_random_uuid(),
  project_id          uuid not null references public.solar_projects (id) on delete cascade,
  owner_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name                text not null check (char_length(btrim(name)) between 1 and 120),
  inputs              jsonb not null check (jsonb_typeof(inputs) = 'object'),
  results             jsonb check (results is null or jsonb_typeof(results) = 'object'),
  tariff_rule_id      uuid references public.tariff_rules (id) on delete set null,
  regulatory_rule_id  uuid references public.regulatory_rules (id) on delete set null,
  engine_version      text check (char_length(engine_version) <= 30),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index project_scenarios_project_idx on public.project_scenarios (project_id);
create index project_scenarios_owner_idx on public.project_scenarios (owner_id);
create trigger project_scenarios_set_updated_at before update on public.project_scenarios
  for each row execute function public.set_updated_at();

-- =====================================================================
-- SECURITY
--    Layer 1: GRANTs say which OPERATIONS each role may attempt.
--    Layer 2: RLS policies say which ROWS those operations may touch.
-- =====================================================================

revoke all on public.admin_users, public.discos, public.cities, public.solar_resource,
              public.tariff_rules, public.regulatory_rules, public.equipment_catalog,
              public.solar_projects, public.electricity_bills, public.quotations,
              public.quotation_items, public.project_scenarios
  from anon, authenticated;

-- Reference data: everyone may read (RLS hides drafts / unverified rows).
grant select on public.discos, public.cities, public.solar_resource, public.tariff_rules,
                public.regulatory_rules, public.equipment_catalog
  to anon, authenticated;
-- Signed-in users may attempt writes; RLS allows them only for admins.
grant insert, update, delete on public.discos, public.cities, public.solar_resource,
                                public.tariff_rules, public.regulatory_rules, public.equipment_catalog
  to authenticated;

-- Customer data: signed-in users only. anon gets NOTHING.
grant select, insert, update, delete on public.solar_projects, public.electricity_bills,
                                        public.quotations, public.quotation_items,
                                        public.project_scenarios
  to authenticated;

grant select on public.admin_users to authenticated;

revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;
revoke execute on function public.is_valid_monthly_array(numeric[]) from public;
grant execute on function public.is_valid_monthly_array(numeric[]) to anon, authenticated;

alter table public.admin_users       enable row level security;
alter table public.discos            enable row level security;
alter table public.cities            enable row level security;
alter table public.solar_resource    enable row level security;
alter table public.tariff_rules      enable row level security;
alter table public.regulatory_rules  enable row level security;
alter table public.equipment_catalog enable row level security;
alter table public.solar_projects    enable row level security;
alter table public.electricity_bills enable row level security;
alter table public.quotations        enable row level security;
alter table public.quotation_items   enable row level security;
alter table public.project_scenarios enable row level security;

-- admin_users: a signed-in user can only check their own row. No API writes.
create policy "admin_users: read own row" on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------- Reference data policies ----------
create policy "discos: public read" on public.discos for select to anon, authenticated
  using (is_active or (select public.is_admin()));
create policy "cities: public read" on public.cities for select to anon, authenticated
  using (is_active or (select public.is_admin()));
-- Published AND superseded versions are readable, so old saved results can be explained.
create policy "solar_resource: public read" on public.solar_resource for select to anon, authenticated
  using (status <> 'draft' or (select public.is_admin()));
create policy "tariff_rules: public read" on public.tariff_rules for select to anon, authenticated
  using (status <> 'draft' or (select public.is_admin()));
create policy "regulatory_rules: public read" on public.regulatory_rules for select to anon, authenticated
  using (status <> 'draft' or (select public.is_admin()));
create policy "equipment_catalog: public read" on public.equipment_catalog for select to anon, authenticated
  using (verification_status = 'verified' or (select public.is_admin()));

-- Admin writes on every reference table (one insert/update/delete policy each).
do $$
declare t text;
begin
  foreach t in array array['discos', 'cities', 'solar_resource', 'tariff_rules',
                           'regulatory_rules', 'equipment_catalog']
  loop
    execute format('create policy "%1$s: admin insert" on public.%1$I for insert to authenticated
                      with check ((select public.is_admin()))', t);
    execute format('create policy "%1$s: admin update" on public.%1$I for update to authenticated
                      using ((select public.is_admin())) with check ((select public.is_admin()))', t);
    execute format('create policy "%1$s: admin delete" on public.%1$I for delete to authenticated
                      using ((select public.is_admin()))', t);
  end loop;
end $$;

-- ---------- Customer data policies ----------
-- Projects: only the owner. (Admins are NOT given access to customer data.)
create policy "solar_projects: owner all" on public.solar_projects for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- Child rows: owner_id must be you AND the parent project must be yours.
create policy "electricity_bills: owner all" on public.electricity_bills for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.solar_projects p
                where p.id = project_id and p.owner_id = (select auth.uid()))
  );

create policy "quotations: owner all" on public.quotations for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.solar_projects p
                where p.id = project_id and p.owner_id = (select auth.uid()))
  );

create policy "quotation_items: owner all" on public.quotation_items for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.quotations q
                where q.id = quotation_id and q.owner_id = (select auth.uid()))
  );

create policy "project_scenarios: owner all" on public.project_scenarios for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.solar_projects p
                where p.id = project_id and p.owner_id = (select auth.uid()))
  );

-- =====================================================================
-- Reference lists (real names only; no tariffs or rules).
-- Coordinates are left empty until taken from a cited source.
-- =====================================================================
insert into public.discos (code, name_en, name_ur) values
  ('PESCO', 'Peshawar Electric Supply Company', 'پشاور الیکٹرک سپلائی کمپنی')
on conflict (code) do nothing;

insert into public.cities (name_en, name_ur, province, disco_code)
select 'Peshawar', 'پشاور', 'Khyber Pakhtunkhwa', 'PESCO'
where not exists (select 1 from public.cities where lower(name_en) = 'peshawar');

-- =====================================================================
-- MAKE YOURSELF AN ADMIN (later, after you sign up in the app):
--   insert into public.admin_users (user_id)
--   select id from auth.users where email = 'YOUR-EMAIL-HERE';
-- =====================================================================
