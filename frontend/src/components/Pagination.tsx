import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Backend sahifa hajmi (DRF PAGE_SIZE). */
export const PAGE_SIZE = 50

/** Sahifalash: "1–50 / 214" va Oldingi/Keyingi. `count` noma'lum bo'lsa faqat sahifa raqami. */
export function Pagination({
  page,
  count,
  hasNext,
  onPage,
  pageSize = PAGE_SIZE,
  className,
}: {
  page: number
  count?: number
  hasNext: boolean
  onPage: (p: number) => void
  pageSize?: number
  className?: string
}) {
  if (page <= 1 && !hasNext) {
    return count != null ? <div className={cn('text-sm text-muted tabular-nums', className)}>Jami: {count}</div> : null
  }
  const from = (page - 1) * pageSize + 1
  const to = count != null ? Math.min(count, page * pageSize) : page * pageSize
  return (
    <nav className={cn('flex items-center justify-between gap-2 text-sm text-muted', className)} aria-label="Sahifalar">
      <span className="tabular-nums" aria-live="polite">
        {count != null ? `${from}–${to} / ${count}` : `${page}-sahifa`}
      </span>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft /> Oldingi
        </Button>
        <Button variant="outline" size="sm" disabled={!hasNext} onClick={() => onPage(page + 1)}>
          Keyingi <ChevronRight />
        </Button>
      </div>
    </nav>
  )
}
