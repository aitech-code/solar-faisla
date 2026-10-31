-- =====================================================================
-- Solar Faisla: official reference data (run ONCE in Supabase SQL Editor,
-- after the initial schema). Safe to run again: it skips rows that exist.
--
-- 1. PESCO residential tariff A-1 from S.R.O. 279(I)/2026 (12 Feb 2026),
--    Annex-A-1 column D, cross-checked with Annex-C. Published + verified.
-- 2. NEPRA (Prosumer) Regulations 2026 as the net-billing rule. The export
--    rate figure is NOT in the regulations, so export_rate_pkr_per_kwh is
--    left empty; the app then uses its built-in, clearly marked news figure.
-- =====================================================================

insert into public.tariff_rules
  (disco_code, category, version_label, components, effective_from,
   source_title, source_document_date, status, verification_status, verified_at, notes)
select 'PESCO', 'residential', 'S.R.O. 279(I)/2026',
  '{
    "lifeline":    [{"upTo": 50, "rate": 3.95, "fixedPerKW": 0}, {"upTo": 100, "rate": 7.74, "fixedPerKW": 0}],
    "protected":   [{"upTo": 100, "rate": 10.54, "fixedPerKW": 200}, {"upTo": 200, "rate": 13.01, "fixedPerKW": 300}],
    "unprotected": [{"upTo": 100, "rate": 22.44, "fixedPerKW": 275}, {"upTo": 200, "rate": 28.91, "fixedPerKW": 300},
                    {"upTo": 300, "rate": 33.1, "fixedPerKW": 350},  {"upTo": 400, "rate": 36.46, "fixedPerKW": 400},
                    {"upTo": 500, "rate": 38.95, "fixedPerKW": 500}, {"upTo": 600, "rate": 40.22, "fixedPerKW": 675},
                    {"upTo": 700, "rate": 41.85, "fixedPerKW": 675}, {"upTo": null, "rate": 47.2, "fixedPerKW": 675}],
    "touFromSanctionedKW": 5,
    "tou": {"peak": 46.85, "offPeak": 34.53, "fixedPerKW": 675, "fixedLoadShare": 0.5},
    "minimumCharge": {"single": 75, "three": 150}
  }'::jsonb,
  '2026-02-12',
  'Ministry of Energy notification of NEPRA decision dated 11 Feb 2026 (rationalization of tariff of XWDISCOs and K-Electric)',
  '2026-02-12', 'published', 'verified', now(),
  'Annex-A-1, A-1 Residential, column D (PDF page 15); same rates in Annex-C (page 20). Excludes taxes and fuel price adjustment.'
where not exists (
  select 1 from public.tariff_rules where disco_code = 'PESCO' and version_label = 'S.R.O. 279(I)/2026'
);

insert into public.regulatory_rules
  (name, regime, export_rate_basis, export_rate_pkr_per_kwh, agreement_years, max_system_vs_sanctioned,
   transformer_cap_pct, settlement_rule, applies_to, effective_from, source_title, source_document_date,
   status, verification_status, verified_at, notes)
select 'NEPRA (Prosumer) Regulations, 2026', 'net_billing', 'National average energy purchase price (reg 14(1)(b))', null, 5, 1,
  80, 'Surplus credited to the next billing cycle or paid quarterly (reg 14(2))',
  '3-phase 400 V or 11 kV consumers (reg 2(1)(v)); capacity up to sanctioned load (reg 3(2))',
  '2026-02-09', 'National Electric Power Regulatory Authority (Prosumer) Regulations, 2026 (S.R.O. 251(I)/2026)', '2026-02-09',
  'published', 'verified', now(),
  'Export rate figure not stated in the regulations; NEPRA may revise it (reg 14(3)).'
where not exists (
  select 1 from public.regulatory_rules where name = 'NEPRA (Prosumer) Regulations, 2026'
);
