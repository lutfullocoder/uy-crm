import { useSyncExternalStore } from 'react'

export type Theme = 'dark' | 'light'
const KEY = 'uycrm.theme'

const current = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')
const listeners = new Set<() => void>()

function toggle() {
  const next: Theme = current() === 'dark' ? 'light' : 'dark'
  if (next === 'light') document.documentElement.dataset.theme = 'light'
  else delete document.documentElement.dataset.theme
  localStorage.setItem(KEY, next)
  listeners.forEach((l) => l())
}

/** To'q/och rejim: <html data-theme>, localStorage'da saqlanadi. Holat umumiy — yuqori panel va profil menyusi mos turadi. */
export function useTheme() {
  const theme = useSyncExternalStore((l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, current)
  return { theme, toggle }
}
