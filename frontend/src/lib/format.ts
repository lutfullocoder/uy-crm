const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 })

const nfExact = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })

export function money(value: string | number | null | undefined, currency?: string, exact = false): string {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  const s = (exact ? nfExact : nf).format(n).replace(',', '.').replace(/ /g, ' ')
  if (currency === 'USD') return `$${s}`
  if (currency === 'UZS') return `${s} so'm`
  return s
}

/** Tiyin/sentgacha aniq summa (shartnoma va to'lovlar uchun). */
export const moneyExact = (value: string | number | null | undefined, currency?: string) => money(value, currency, true)

/** Qisqa summa: 1,2 mln / 350 ming. */
export function shortMoney(value: string | number, currency: 'USD' | 'UZS'): string {
  const n = Number(value)
  if (!n) return ''
  let s: string
  if (n >= 1e9) s = `${(n / 1e9).toFixed(1).replace('.0', '')} mlrd`
  else if (n >= 1e6) s = `${(n / 1e6).toFixed(1).replace('.0', '')} mln`
  else if (n >= 1e3) s = `${Math.round(n / 1e3)} ming`
  else s = String(Math.round(n))
  return currency === 'USD' ? `$${s}` : `${s} so'm`
}

const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek']

function pad(n: number) {
  return String(n).padStart(2, '0')
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  const now = new Date()
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const sameDay = d.toDateString() === now.toDateString()
  if (sameDay) return `Bugun, ${time}`
  const y = new Date(now)
  y.setDate(now.getDate() - 1)
  if (d.toDateString() === y.toDateString()) return `Kecha, ${time}`
  const t = new Date(now)
  t.setDate(now.getDate() + 1)
  if (d.toDateString() === t.toDateString()) return `Ertaga, ${time}`
  const year = d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : ''
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${year}, ${time}`
}

export function dateOnly(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase()
}

/** +998901234567 -> +998 90 123 45 67 */
export function phone(p: string | null | undefined): string {
  if (!p) return ''
  const m = p.match(/^\+?998(\d{2})(\d{3})(\d{2})(\d{2})$/)
  return m ? `+998 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : p
}

export const STATE_LABELS: Record<string, string> = {
  new: 'Yangi',
  in_work: 'Ishda',
  stale: 'Eski',
  returned: 'Qaytgan',
  closed: 'Yopilgan',
}

export const ROLE_LABELS: Record<string, string> = {
  operator: 'Operator',
  office_manager: 'Ofis menejeri',
  rop: 'ROP',
}

/** Ismdan barqaror rang (avatar uchun). */
export function avatarColor(seed: string | number): string {
  const colors = ['#4C8BF7', '#22A06B', '#E2683C', '#8F5CF6', '#D9488F', '#0EA5B7', '#C58A12']
  const s = String(seed)
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return colors[Math.abs(h) % colors.length]
}

/** Sana o'tib ketganmi (muddati o'tgan vazifa belgisi uchun). */
export function isPast(iso: string | null | undefined): boolean {
  return !!iso && new Date(iso).getTime() < Date.now()
}

/** Vaqt `ms` ichida boshlanadimi yoki allaqachon boshlanganmi. */
export function startsWithin(iso: string, ms: number): boolean {
  return new Date(iso).getTime() <= Date.now() + ms
}

/** Sanadan bugungacha necha to'liq kun o'tgan. */
export function daysSince(iso: string | null | undefined): number {
  if (!iso) return 0
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000))
}
