import { RotateCcw, type LucideIcon } from 'lucide-react'
import { type ReactNode } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { initials } from '../lib/format'
import { Button } from '@/components/ui/button'

export function Avatar({ name, seed, size = 40 }: { name: string; seed?: string | number; size?: number }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full bg-accent-subtle font-semibold text-primary-text ring-1 ring-line ring-inset"
      style={{ width: size, height: size, fontSize: Math.max(11, size * 0.38) }}
      data-seed={seed}
      aria-hidden
    >
      {initials(name)}
    </div>
  )
}

export function StageBadge({ name, color }: { name: string; color?: string }) {
  return (
    <span className="inline-flex h-6 max-w-full items-center gap-1.5 rounded-md bg-panel-2 px-2 text-xs font-medium text-text">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color || 'var(--color-neutral)' }} aria-hidden />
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

/** Ro'yxat/jadval qatorlari shaklidagi skeleton (300ms dan keyin ko'rinadi). */
export function ListSkeleton({ rows = 6, className = '' }: { rows?: number; className?: string }) {
  return (
    <div className={`skeleton-delay divide-y divide-line ${className}`} role="status" aria-label="Yuklanmoqda">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3">
          <div className="size-8 shrink-0 animate-pulse rounded-full bg-panel-2 motion-reduce:animate-none" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 animate-pulse rounded bg-panel-2 motion-reduce:animate-none" style={{ width: `${60 - ((i * 17) % 30)}%` }} />
            <div className="h-3 w-1/4 animate-pulse rounded bg-panel-2 motion-reduce:animate-none" />
          </div>
          <div className="hidden h-3.5 w-20 animate-pulse rounded bg-panel-2 sm:block motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  )
}

/** Sahifa birinchi ochilganda: sarlavha + kartalar shaklidagi skeleton. */
export function PageLoader({ variant = 'cards' }: { variant?: 'cards' | 'columns' | 'list' }) {
  const block = 'animate-pulse rounded-xl border border-line bg-panel motion-reduce:animate-none'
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
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/25 bg-danger/8 px-4 py-2.5 text-sm text-danger-text" role="alert">
      <span className="min-w-0 flex-1">{msg}</span>
      {onRetry && (
        <Button variant="outline" className="h-8 shrink-0" onClick={onRetry}>
          <RotateCcw size={14} /> Qayta urinish
        </Button>
      )}
    </div>
  )
}

/** Bo'sh holat: nima bo'ldi + nima qilish kerak (`hint`) + tugma (`action`). */
export function Empty({ children, hint, action, icon: Icon }: { children: ReactNode; hint?: ReactNode; action?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm">
      {Icon && (
        <span className="mb-1 flex size-10 items-center justify-center rounded-lg bg-panel-2 text-muted" aria-hidden>
          <Icon size={18} />
        </span>
      )}
      <div className="font-medium text-text">{children}</div>
      {hint && <div className="max-w-sm text-xs text-muted">{hint}</div>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}

/** Umumiy oyna — shadcn Dialog ustida (fokus tuzog'i, Esc faqat eng ustidagisini yopadi). */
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
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className={cn('max-h-[90vh] overflow-y-auto', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div>{children}</div>
      </DialogContent>
    </Dialog>
  )
}

export function PageHeader({ title, description, children }: { title: string; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight md:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}
