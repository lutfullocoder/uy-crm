import { Check } from 'lucide-react'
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
