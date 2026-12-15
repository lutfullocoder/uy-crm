/**
 * Backend bilan ishlash: JWT tokenlarni saqlash, 401 da yangilash,
 * yangilab bo'lmasa /login ga qaytarish. Barcha yo'llar /api orqali (Vite proxy).
 */

const ACCESS_KEY = 'uycrm.access'
const REFRESH_KEY = 'uycrm.refresh'

export const tokens = {
  get access() {
    return localStorage.getItem(ACCESS_KEY)
  },
  get refresh() {
    return localStorage.getItem(REFRESH_KEY)
  },
  set(access: string, refresh?: string) {
    localStorage.setItem(ACCESS_KEY, access)
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh)
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
  },
}

export class ApiError extends Error {
  status: number
  data: unknown
  constructor(status: number, data: unknown) {
    super(errorMessage(data) || `Xatolik (${status})`)
    this.status = status
    this.data = data
  }
}

/** DRF xatosidan o'qiladigan bitta matn yasaydi. */
export function errorMessage(data: unknown): string {
  if (!data) return ''
  if (typeof data === 'string') return data
  if (Array.isArray(data)) return data.map(errorMessage).filter(Boolean).join(' ')
  if (typeof data === 'object') {
    const parts: string[] = []
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      if (k === 'code') continue
      const msg = errorMessage(v)
      if (msg) parts.push(msg)
    }
    return parts.join(' ')
  }
  return String(data)
}

/** DRF 400 javobidan maydon xatolari: `{ phone: "Noto'g'ri raqam" }`. Umumiy xato `non_field_errors`/`detail` da qoladi. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || err.status !== 400 || !err.data || typeof err.data !== 'object' || Array.isArray(err.data)) return {}
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(err.data as Record<string, unknown>)) {
    if (k === 'non_field_errors' || k === 'detail' || k === 'code') continue
    const msg = errorMessage(v)
    if (msg) out[k] = msg
  }
  return out
}

let refreshing: Promise<boolean> | null = null

async function refreshAccess(): Promise<boolean> {
  const refresh = tokens.refresh
  if (!refresh) return false
  refreshing ??= (async () => {
    try {
      const res = await fetch('/api/auth/refresh/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh }),
      })
      if (!res.ok) return false
      const data = (await res.json()) as { access: string; refresh?: string }
      tokens.set(data.access, data.refresh)
      return true
    } catch {
      return false
    } finally {
      setTimeout(() => (refreshing = null), 0)
    }
  })()
  return refreshing
}

let onAuthLost: () => void = () => {
  tokens.clear()
  if (location.pathname !== '/login') location.assign('/login')
}
export function setOnAuthLost(fn: () => void) {
  onAuthLost = fn
}

type Query = Record<string, string | number | boolean | null | undefined | (string | number)[]>

export function buildQuery(params?: Query): string {
  if (!params) return ''
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue
    if (Array.isArray(v)) {
      if (v.length) sp.set(k, v.join(','))
    } else sp.set(k, String(v))
  }
  const s = sp.toString()
  return s ? `?${s}` : ''
}

interface Options {
  method?: string
  body?: unknown
  query?: Query
  auth?: boolean
}

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const { method = 'GET', body, query, auth = true } = opts
  const url = `/api${path}${buildQuery(query)}`

  const doFetch = () => {
    const headers: Record<string, string> = {}
    if (auth && tokens.access) headers.Authorization = `Bearer ${tokens.access}`
    let payload: BodyInit | undefined
    if (body instanceof FormData) payload = body
    else if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      payload = JSON.stringify(body)
    }
    return fetch(url, { method, headers, body: payload })
  }

  let res = await doFetch()
  if (res.status === 401 && auth) {
    if (await refreshAccess()) res = await doFetch()
    else {
      onAuthLost()
      throw new ApiError(401, { detail: 'Sessiya tugadi, qayta kiring.' })
    }
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  let data: unknown = text
  try {
    data = text ? JSON.parse(text) : undefined
  } catch {
    // JSON emas (masalan, Django xato sahifasi)
    data = res.ok ? text : `Server xatosi (${res.status})`
  }
  if (!res.ok) throw new ApiError(res.status, data)
  return data as T
}

/** DRF ba'zan massiv, ba'zan sahifalangan obyekt qaytaradi (sxema bilan mos emas) — ikkalasini ham qabul qilamiz. */
export function listOf<T>(d: T[] | { results: T[] } | null | undefined): T[] {
  if (!d) return []
  return Array.isArray(d) ? d : d.results
}

/** Avtorizatsiya talab qiladigan faylni (chek, shartnoma, planirovka) Blob sifatida olish. */
export async function apiBlob(path: string): Promise<{ blob: Blob; filename: string }> {
  const go = () =>
    fetch(`/api${path}`, { headers: tokens.access ? { Authorization: `Bearer ${tokens.access}` } : {} })
  let res = await go()
  if (res.status === 401 && (await refreshAccess())) res = await go()
  if (!res.ok) {
    let data: unknown = `Fayl yuklanmadi (${res.status})`
    try {
      data = await res.json()
    } catch {
      /* fayl emas */
    }
    throw new ApiError(res.status, data)
  }
  const cd = res.headers.get('Content-Disposition') ?? ''
  const m = cd.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i)
  const filename = m ? decodeURIComponent(m[1] ?? m[2]) : path.split('/').filter(Boolean).pop() ?? 'fayl'
  return { blob: await res.blob(), filename }
}

/** Faylni yuklab olish (brauzerda saqlash oynasi). */
export async function downloadFile(path: string): Promise<void> {
  const { blob, filename } = await apiBlob(path)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
