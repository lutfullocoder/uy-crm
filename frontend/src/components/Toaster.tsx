import { CheckCircle2, X, XCircle } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { cn } from '@/lib/utils'
import { dismiss, snapshot, subscribe } from './toast'

/** Ilova ildizida bir marta qo'yiladi. */
export function Toaster() {
  const list = useSyncExternalStore(subscribe, snapshot)
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6">
      {list.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          className={cn(
            'pointer-events-auto flex max-w-md items-center gap-2 rounded-lg border bg-panel py-2 pr-1 pl-4 text-sm shadow-md',
            'animate-in fade-in slide-in-from-bottom-2 duration-150',
            t.kind === 'error' ? 'border-danger/25' : 'border-line',
          )}
        >
          {t.kind === 'success' && <CheckCircle2 size={16} className="shrink-0 text-success-text" aria-hidden />}
          {t.kind === 'error' && <XCircle size={16} className="shrink-0 text-danger-text" aria-hidden />}
          <span className="min-w-0 flex-1">{t.text}</span>
          <button
            type="button"
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-panel-2 hover:text-text focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none"
            onClick={() => dismiss(t.id)}
            aria-label="Xabarni yopish"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
