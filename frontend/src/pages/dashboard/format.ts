import { money } from '../../lib/format'

export const pct = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v)}%`)

export function revenueText(r: Record<string, string> | undefined) {
  const parts = Object.entries(r ?? {}).filter(([, v]) => Number(v))
  return parts.length ? parts.map(([c, v]) => money(v, c)).join(' + ') : '0'
}
