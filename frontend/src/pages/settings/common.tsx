import { Check, Plus } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Tanlov chipi — sozlamalar formalarida va lid filtrida bir xil uslub. */
export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none',
        on ? 'bg-accent-subtle font-medium text-primary-text ring-1 ring-primary/40 ring-inset' : 'bg-panel-2 text-muted hover:text-text',
      )}
    >
      {on && <Check size={14} aria-hidden />}
      {children}
    </button>
  )
}

/** Yon paneldagi forma bo'limi: sarlavha, qisqa izoh va maydonlar. */
export function FormSection({ title, hint, htmlFor, children }: { title: string; hint?: ReactNode; htmlFor?: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5 border-b border-line-soft px-5 py-4 last:border-b-0">
      <div>
        {htmlFor ? (
          <label htmlFor={htmlFor} className="text-sm font-medium">{title}</label>
        ) : (
          <h3 className="text-sm font-medium">{title}</h3>
        )}
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

/** Tayyor ranglar (ma'lumot sifatida saqlanadi; o'zboshimcha rang ham tanlash mumkin). */
const SWATCHES = ['#635BDB', '#3B82F6', '#0EA5E9', '#14B8A6', '#22C55E', '#84CC16', '#EAB308', '#F97316', '#EF4444', '#EC4899', '#8B5CF6', '#64748B']

/** Rang tanlash: tayyor ranglar + «+» orqali istalgan rang. */
export function ColorSwatches({ value, onChange, ringOffset = 'ring-offset-elevated' }: { value: string; onChange: (c: string) => void; ringOffset?: string }) {
  const custom = !SWATCHES.some((c) => c.toLowerCase() === value.toLowerCase())
  return (
    <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Rang">
      {SWATCHES.map((c) => {
        const on = c.toLowerCase() === value.toLowerCase()
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={c}
            onClick={() => onChange(c)}
            className={cn('flex size-7 items-center justify-center rounded-full ring-offset-2 transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none', ringOffset, on && 'ring-2 ring-text')}
            style={{ background: c }}
          >
            {on && <Check size={14} className="text-white" strokeWidth={3} aria-hidden />}
          </button>
        )
      })}
      <label
        className={cn('relative flex size-7 cursor-pointer items-center justify-center rounded-full border border-dashed border-input text-muted ring-offset-2 hover:text-text', ringOffset, custom && 'border-solid ring-2 ring-text')}
        style={custom ? { background: value } : undefined}
        title="Boshqa rang"
      >
        {!custom && <Plus size={14} aria-hidden />}
        <input type="color" className="absolute inset-0 cursor-pointer opacity-0" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Boshqa rang" />
      </label>
    </div>
  )
}

/** Ro'yxat qatoridagi rang nuqtasi: bosilsa palitra ochiladi. */
export function ColorDot({ value, onChange, label = 'Rangni o\'zgartirish', disabled }: { value: string; onChange: (c: string) => void; label?: string; disabled?: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <button
          type="button"
          aria-label={label}
          title={label}
          className="flex size-7 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-panel-2 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none disabled:pointer-events-none"
        >
          <span className="size-3 rounded-full ring-1 ring-black/10 ring-inset" style={{ background: value }} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60 p-3">
        <ColorSwatches value={value} onChange={onChange} ringOffset="ring-offset-popover" />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
