/*
  What the AI adviser is told about the user's own inputs on this device.
  Only numbers and choices: no names, labels, addresses or photos.
*/
import { findCity } from '../data/cities'
import type { Quote } from '../engine/quotes'
import type { CalculatorForm } from './calculatorForm'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function buildAgentContext(form: CalculatorForm, quotes: Quote[]): string {
  const lines: string[] = []
  const city = findCity(form.cityId)
  lines.push(`city_id: ${city.id} (${city.en}, ${city.disco})`)
  lines.push(`connection phase: ${form.phase}`)
  if (form.sanctionedLoadKW.trim()) lines.push(`sanctioned load kW: ${form.sanctionedLoadKW.trim()}`)
  if (form.roofAreaSqFt.trim()) lines.push(`roof area sq ft: ${form.roofAreaSqFt.trim()}`)
  const known = form.months.map((m, i) => (m.trim() ? `${MONTHS[i]} ${m.trim()}` : null)).filter(Boolean)
  lines.push(known.length ? `monthly units (Jan..Dec, kWh): ${form.months.map((m) => (m.trim() ? m.trim() : 'null')).join(', ')}` : 'monthly units: not entered yet')
  quotes.slice(0, 3).forEach((q, i) => {
    const parts = [
      q.grandTotal && `total Rs ${q.grandTotal}`,
      q.panelWatt && q.panelQty && `${q.panelQty} x ${q.panelWatt} W panels${q.panelBrand ? ` (${q.panelBrand})` : ''}`,
      q.statedSystemKW && `stated ${q.statedSystemKW} kW`,
      q.inverterKW && `inverter ${q.inverterKW} kW ${q.inverterPhase}${q.inverterBrand ? ` (${q.inverterBrand})` : ''}`,
      q.hasBattery && `battery ${q.batteryKWh || '?'} kWh`,
      q.panelProductWarranty && `panel warranty ${q.panelProductWarranty} y`,
      q.inverterWarranty && `inverter warranty ${q.inverterWarranty} y`,
      q.advancePct && `advance ${q.advancePct}%`,
      q.netBillingPromised && 'mentions net billing',
    ].filter(Boolean)
    if (parts.length) lines.push(`quotation ${i + 1}: ${parts.join('; ')}`)
  })
  return lines.join('\n')
}
