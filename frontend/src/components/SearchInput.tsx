import { Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/**
 * Qidiruv maydoni — hamma ro'yxatda bir xil: yozish to'xtagach 300ms da qidiradi,
 * Enter darhol qidiradi, X tozalaydi. Qiymat chaqiruvchida (odatda URL'da) saqlanadi.
 */
export function SearchInput({
  value,
  onChange,
  placeholder = 'Qidirish',
  label,
  className,
  inputMode,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  label: string
  className?: string
  inputMode?: 'search' | 'tel' | 'numeric'
}) {
  const [text, setText] = useState(value)
  const last = useRef(value)

  // Tashqaridan o'zgarsa (orqaga tugmasi, filtrni tozalash) — maydon ham yangilanadi.
  useEffect(() => {
    if (value !== last.current) {
      last.current = value
      setText(value)
    }
  }, [value])

  useEffect(() => {
    const v = text.trim()
    if (v === last.current) return
    const t = setTimeout(() => {
      last.current = v
      onChange(v)
    }, 300)
    return () => clearTimeout(t)
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- faqat matn o'zgarganda
  }, [text])

  function commit(v: string) {
    last.current = v
    onChange(v)
  }

  return (
    <form
      role="search"
      className={cn('relative', className)}
      onSubmit={(e) => {
        e.preventDefault()
        commit(text.trim())
      }}
    >
      <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden />
      <Input
        type="search"
        inputMode={inputMode}
        className="pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
        placeholder={placeholder}
        aria-label={label}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {text && (
        <button
          type="button"
          className="absolute top-1/2 right-1 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-panel-2 hover:text-text focus-visible:ring-[3px] focus-visible:ring-ring/35 focus-visible:outline-none"
          onClick={() => {
            setText('')
            commit('')
          }}
          aria-label="Qidiruvni tozalash"
        >
          <X size={14} />
        </button>
      )}
    </form>
  )
}
