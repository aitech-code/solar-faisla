/*
  All interface text, in English and Urdu.
  The Urdu object must have every English key (TypeScript enforces it),
  and tests check placeholders like {phase} match in both languages.
*/

export const LANGUAGES = ['en', 'ur'] as const
export type Language = (typeof LANGUAGES)[number]

const en = {
  appName: 'Solar Faisla',
  tagline: 'Plan solar with confidence. Compare quotations fairly.',
  skipToContent: 'Skip to main content',
  languageLabel: 'Language',
  mainNavLabel: 'Main sections',

  // Navigation
  nav_dashboard: 'Home',
  nav_calculator: 'Calculator',
  nav_bills: 'Bills',
  nav_quotes: 'Quotations',
  nav_finance: 'Savings',
  nav_equipment: 'Equipment',
  nav_rules: 'Rules & tariffs',
  nav_report: 'Report',

  // Dashboard
  areaNotice: 'First supported area: Peshawar (PESCO), residential connections.',
  rulesNotice:
    'Pakistan’s solar rules changed in 2026 (net billing). Every result will show which rule version and date it uses.',
  startButton: 'Start a new solar project',
  stepsHeading: 'How it works',
  step1: 'Enter your electricity units from past bills.',
  step2: 'Get a preliminary system size and savings estimate.',
  step3: 'Compare installer quotations side by side, with questions to ask.',
  toolsHeading: 'Tools',
  card_newProject_title: 'New solar project',
  card_newProject_desc: 'Start with your city, connection and bills.',
  card_calculator_title: 'Solar size calculator',
  card_calculator_desc: 'Estimate system size, number of panels and roof area.',
  card_consumption_title: 'Electricity use analysis',
  card_consumption_desc: 'See your monthly units and seasonal pattern.',
  card_bills_title: 'Electricity bills',
  card_bills_desc: 'Enter units from your past bills.',
  card_quotes_title: 'Compare quotations',
  card_quotes_desc: 'See what each installer offers — and what is missing.',
  card_equipment_title: 'Equipment guide',
  card_equipment_desc: 'Understand panels, inverters, batteries and warranties.',
  card_finance_title: 'Savings & payback',
  card_finance_desc: 'Estimate your bill after solar and the payback period.',
  card_report_title: 'Download report',
  card_report_desc: 'A clear summary to share with family or installers.',
  comingInPhase: 'Coming in phase {phase}',

  // Placeholder pages
  pageComingBody: 'This section is being built and tested. It will be available in phase {phase}.',
  backHome: 'Back to home',
  notFoundTitle: 'Page not found',

  // Trust & footer
  disclaimer: 'Preliminary estimates only — not a certified engineering design or financial advice.',
  independence: 'Independent: no installer can pay to be ranked or recommended.',
  privacy: 'Your data stays on this device unless you choose to save it to an account.',
  versionNote: 'Prototype · Phase 2',
}

export type TranslationKey = keyof typeof en

const ur: Record<TranslationKey, string> = {
  appName: 'سولر فیصلہ',
  tagline: 'سولر کی منصوبہ بندی اعتماد کے ساتھ کریں۔ کوٹیشنز کا منصفانہ موازنہ کریں۔',
  skipToContent: 'مرکزی مواد پر جائیں',
  languageLabel: 'زبان',
  mainNavLabel: 'مرکزی حصے',

  nav_dashboard: 'ہوم',
  nav_calculator: 'کیلکولیٹر',
  nav_bills: 'بل',
  nav_quotes: 'کوٹیشنز',
  nav_finance: 'بچت',
  nav_equipment: 'آلات',
  nav_rules: 'قوانین و ٹیرف',
  nav_report: 'رپورٹ',

  areaNotice: 'پہلا دستیاب علاقہ: پشاور (پیسکو)، رہائشی کنکشن۔',
  rulesNotice:
    '2026 میں پاکستان کے سولر قوانین تبدیل ہوئے (نیٹ بلنگ)۔ ہر نتیجے میں دکھایا جائے گا کہ قوانین کا کون سا ورژن اور تاریخ استعمال ہوئی۔',
  startButton: 'نیا سولر منصوبہ شروع کریں',
  stepsHeading: 'یہ کیسے کام کرتا ہے',
  step1: 'اپنے پچھلے بلوں سے بجلی کے یونٹس درج کریں۔',
  step2: 'سسٹم کے سائز اور بچت کا ابتدائی اندازہ حاصل کریں۔',
  step3: 'انسٹالرز کی کوٹیشنز کا آمنے سامنے موازنہ کریں، پوچھنے کے سوالات کے ساتھ۔',
  toolsHeading: 'ٹولز',
  card_newProject_title: 'نیا سولر منصوبہ',
  card_newProject_desc: 'اپنے شہر، کنکشن اور بلوں سے آغاز کریں۔',
  card_calculator_title: 'سولر سائز کیلکولیٹر',
  card_calculator_desc: 'سسٹم کا سائز، پینلز کی تعداد اور چھت کی جگہ کا اندازہ لگائیں۔',
  card_consumption_title: 'بجلی کے استعمال کا تجزیہ',
  card_consumption_desc: 'اپنے ماہانہ یونٹس اور موسمی رجحان دیکھیں۔',
  card_bills_title: 'بجلی کے بل',
  card_bills_desc: 'اپنے پچھلے بلوں سے یونٹس درج کریں۔',
  card_quotes_title: 'کوٹیشنز کا موازنہ',
  card_quotes_desc: 'دیکھیں ہر انسٹالر کیا پیش کر رہا ہے — اور کیا شامل نہیں۔',
  card_equipment_title: 'آلات کی رہنمائی',
  card_equipment_desc: 'پینلز، انورٹرز، بیٹریوں اور وارنٹی کو سمجھیں۔',
  card_finance_title: 'بچت اور سرمایہ کی واپسی',
  card_finance_desc: 'سولر کے بعد بل اور سرمایہ واپسی کی مدت کا اندازہ لگائیں۔',
  card_report_title: 'رپورٹ ڈاؤن لوڈ کریں',
  card_report_desc: 'گھر والوں یا انسٹالرز کے ساتھ شیئر کرنے کے لیے واضح خلاصہ۔',
  comingInPhase: 'مرحلہ {phase} میں دستیاب ہوگا',

  pageComingBody: 'یہ حصہ تیار اور جانچا جا رہا ہے۔ یہ مرحلہ {phase} میں دستیاب ہوگا۔',
  backHome: 'واپس ہوم پیج پر',
  notFoundTitle: 'صفحہ نہیں ملا',

  disclaimer: 'صرف ابتدائی اندازے — یہ مصدقہ انجینئرنگ ڈیزائن یا مالی مشورہ نہیں۔',
  independence: 'آزاد: کوئی انسٹالر درجہ بندی یا سفارش کے لیے ادائیگی نہیں کر سکتا۔',
  privacy: 'آپ کا ڈیٹا اسی ڈیوائس پر رہتا ہے جب تک آپ اسے اکاؤنٹ میں محفوظ کرنے کا انتخاب نہ کریں۔',
  versionNote: 'آزمائشی ورژن · مرحلہ 2',
}

export const translations: Record<Language, Record<TranslationKey, string>> = { en, ur }

export const DIRECTION: Record<Language, 'ltr' | 'rtl'> = { en: 'ltr', ur: 'rtl' }

export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', ur: 'اردو' }

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value)
}

/** Replace {name} placeholders with values. Unknown placeholders are left as-is. */
export function fillPlaceholders(text: string, values?: Record<string, string | number>): string {
  if (!values) return text
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match))
}
