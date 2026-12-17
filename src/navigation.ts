import type { TranslationKey } from './i18n/translations'

/** One place that lists every section, its address, and the phase that builds it. */
export interface Section {
  id: string
  path: string
  navKey: TranslationKey
  titleKey: TranslationKey
  descKey: TranslationKey
  icon: string
  /** Phase in which the section becomes usable (see docs/ARCHITECTURE.md §11). */
  phase: number
  /** Show in the mobile bottom bar (max 5 items). */
  inBottomBar: boolean
}

/** Highest phase delivered so far: sections up to this phase are usable. */
export const CURRENT_PHASE = 12

export const SECTIONS: Section[] = [
  { id: 'calculator', path: '/calculator', navKey: 'nav_calculator', titleKey: 'card_calculator_title', descKey: 'card_calculator_desc', icon: '☀', phase: 4, inBottomBar: true },
  { id: 'assistant', path: '/assistant', navKey: 'nav_assistant', titleKey: 'card_assistant_title', descKey: 'card_assistant_desc', icon: '✨', phase: 12, inBottomBar: true },
  { id: 'bills', path: '/calculator', navKey: 'nav_bills', titleKey: 'card_bills_title', descKey: 'card_bills_desc', icon: '🧾', phase: 4, inBottomBar: false },
  { id: 'consumption', path: '/calculator', navKey: 'nav_bills', titleKey: 'card_consumption_title', descKey: 'card_consumption_desc', icon: '📊', phase: 4, inBottomBar: false },
  { id: 'site', path: '/site', navKey: 'nav_site', titleKey: 'card_site_title', descKey: 'card_site_desc', icon: '📍', phase: 10, inBottomBar: false },
  { id: 'quotes', path: '/quotes', navKey: 'nav_quotes', titleKey: 'card_quotes_title', descKey: 'card_quotes_desc', icon: '⚖', phase: 5, inBottomBar: true },
  { id: 'finance', path: '/finance', navKey: 'nav_finance', titleKey: 'card_finance_title', descKey: 'card_finance_desc', icon: '₨', phase: 6, inBottomBar: true },
  { id: 'equipment', path: '/equipment', navKey: 'nav_equipment', titleKey: 'card_equipment_title', descKey: 'card_equipment_desc', icon: '🔌', phase: 7, inBottomBar: false },
  { id: 'rules', path: '/rules', navKey: 'nav_rules', titleKey: 'nav_rules', descKey: 'rulesNotice', icon: '📜', phase: 7, inBottomBar: false },
  { id: 'feedback', path: '/feedback', navKey: 'nav_feedback', titleKey: 'card_feedback_title', descKey: 'card_feedback_desc', icon: '✉', phase: 11, inBottomBar: false },
  { id: 'report', path: '/report', navKey: 'nav_report', titleKey: 'card_report_title', descKey: 'card_report_desc', icon: '📄', phase: 8, inBottomBar: false },
]

/** Unique routes (some cards share a page, e.g. bills + consumption analysis). */
export const ROUTES = SECTIONS.filter((s, i, all) => all.findIndex((o) => o.path === s.path) === i)
