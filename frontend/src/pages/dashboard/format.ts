import { money } from '../../lib/format'

export const pct = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v)}%`)

export function revenueText(r: Record<string, string> | undefined) {
  const parts = Object.entries(r ?? {}).filter(([, v]) => Number(v))
  return parts.length ? parts.map(([c, v]) => money(v, c)).join(' + ') : '0'
}

/** {valyuta: summa} → "$12 000 · 5 000 000 so'm". Valyutalar hech qachon qo'shilmaydi. */
export function moneyMap(m: Record<string, string> | null | undefined): string {
  const parts = Object.entries(m ?? {}).filter(([, v]) => v !== null && v !== undefined)
  return parts.length ? parts.map(([c, v]) => money(v, c)).join(' · ') : '—'
}
