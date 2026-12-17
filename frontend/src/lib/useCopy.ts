import { useEffect, useRef, useState } from 'react'
import { toast } from '../components/toast'

/** Nusxa olish: 2 soniya `copied === key`; xato bo'lsa toast. */
export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  function copy(key: string, text: string) {
    const done = () => {
      setCopied(key)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(null), 2000)
    }
    if (!navigator.clipboard) return toast("Nusxa olib bo'lmadi — brauzer ruxsat bermadi", 'error')
    navigator.clipboard.writeText(text).then(done, () => toast("Nusxa olib bo'lmadi — brauzer ruxsat bermadi", 'error'))
  }
  return { copied, copy }
}
