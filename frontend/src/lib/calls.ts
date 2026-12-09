import type { Call } from '../api/types'

/** 75 → "1:15", 40 → "40 s" */
export function duration(s: number) {
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`
}

export function callLabel(c: Pick<Call, 'direction' | 'status'>) {
  const dir = c.direction === 'inbound' ? 'Kiruvchi' : 'Chiquvchi'
  if (c.status === 'missed') return `${dir} · javobsiz`
  if (c.status === 'ringing') return `${dir} · jiringlamoqda`
  if (c.status === 'in_progress') return `${dir} · suhbatda`
  return dir
}
