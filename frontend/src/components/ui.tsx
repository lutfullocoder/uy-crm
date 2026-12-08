import { RotateCcw, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { avatarColor, initials } from '../lib/format'

export function Avatar({ name, seed, size = 40 }: { name: string; seed?: string | number; size?: number }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.38, background: avatarColor(seed ?? name) }}
      aria-hidden
    >
      {initials(name)}
    </div>
  )
}

export function StageBadge({ name, color }: { name: string; color?: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-2 rounded-lg bg-stage px-2 py-1 text-xs font-medium text-on-stage">
      {color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />}
      <span className="truncate">{name}</span>
    </span>
  )
}

export function Spinner({ className = '' }: { className?: string }) {
  return (
    <div
      className={`h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent ${className}`}
      role="status"
      aria-label="Yuklanmoqda"
    />
  )
}

/** Yuklanish bloki: kulrang chiziqlar (300ms dan keyin ko'rinadi — tez javobda miltillamaydi). */
export function Skeleton({ lines = 3, className = '' }: { lines?: number; className?: string }) {
  return (
    <div className={`skeleton-delay space-y-2 ${className}`} role="status" aria-label="Yuklanmoqda">
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="h-4 animate-pulse rounded-lg bg-panel-2 motion-reduce:animate-none" style={{ width: `${90 - ((i * 23) % 40)}%` }} />
      ))}
    </div>
  )
}

/** Sahifa birinchi ochilganda: sarlavha + kartalar shaklidagi skeleton. */
export function PageLoader({ variant = 'cards' }: { variant?: 'cards' | 'columns' | 'list' }) {
  const block = 'animate-pulse rounded-lg border border-line bg-panel motion-reduce:animate-none'
  return (
    <div className="skeleton-delay p-4 md:p-6" role="status" aria-label="Yuklanmoqda">
      <div className="mb-4 h-6 w-48 animate-pulse rounded-lg bg-panel-2 motion-reduce:animate-none" />
      {variant === 'columns' ? (
        <div className="flex gap-4 overflow-hidden">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="w-[280px] shrink-0 space-y-2">
              <div className={`h-14 ${block}`} />
              <div className={`h-28 ${block}`} />
              <div className={`h-28 ${block}`} />
            </div>
          ))}
        </div>
      ) : variant === 'list' ? (
        <div className="space-y-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className={`h-16 ${block}`} />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className={`h-28 ${block}`} />
          ))}
        </div>
      )}
    </div>
  )
}

/** Xato bloki; `onRetry` berilsa — "Qayta urinish" tugmasi. */
export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : 'Xatolik yuz berdi'
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/40 bg-danger/15 px-4 py-2 text-sm text-danger-text" role="alert">
      <span className="min-w-0 flex-1">{msg}</span>
      {onRetry && (
        <button className="btn-outline h-8 shrink-0" onClick={onRetry}>
          <RotateCcw size={14} /> Qayta urinish
        </button>
      )}
    </div>
  )
}

/** Bo'sh holat: nima bo'ldi + nima qilish kerak (`hint`) + tugma (`action`). */
export function Empty({ children, hint, action, icon: Icon }: { children: ReactNode; hint?: ReactNode; action?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="flex flex-col items-center gap-2 py-8 text-center text-sm">
      {Icon && <Icon size={24} className="text-faint" aria-hidden />}
      <div className="text-muted">{children}</div>
      {hint && <div className="max-w-sm text-xs text-muted">{hint}</div>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}

export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Ichma-ich oynalarda Esc faqat eng ustidagisini yopadi.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const all = document.querySelectorAll('[role="dialog"]')
      if (all[all.length - 1] === ref.current) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-overlay sm:items-center" onClick={onClose}>
      <div
        className={`max-h-[90vh] w-full overflow-y-auto rounded-t-lg bg-panel p-6 shadow-xl sm:rounded-lg ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}
        onClick={(e) => e.stopPropagation()}
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">{title}</h2>
          <button className="btn-ghost -mr-2 p-2" onClick={onClose} aria-label="Yopish">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-lg font-semibold">{title}</h1>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}
