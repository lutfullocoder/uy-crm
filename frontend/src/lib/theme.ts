import { useState } from 'react'

export type Theme = 'dark' | 'light'
const KEY = 'uycrm.theme'

const current = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')

/** To'q/och rejim: <html data-theme>, localStorage'da saqlanadi. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(current)
  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    if (next === 'light') document.documentElement.dataset.theme = 'light'
    else delete document.documentElement.dataset.theme
    localStorage.setItem(KEY, next)
    setTheme(next)
  }
  return { theme, toggle }
}
