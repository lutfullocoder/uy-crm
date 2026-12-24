import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import type { Dashboard } from '../../api/types'
import { pct, revenueText } from './format'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

type Row = Dashboard['funnel']['pipelines'][number]

const COLS = 'flex items-center gap-4 px-4 text-right tabular-nums'

/** «Barcha voronkalar» da: har voronkaga bir qator (etaplar qo'shilmaydi). Bosilsa shu voronka tanlanadi. */
export function FunnelPipelines({ rows, hrefOf }: { rows: Row[]; hrefOf: (id: number) => string }) {
  return (
    <Card className="overflow-hidden">
      <div className={cn(COLS, 'h-9 border-b border-line text-xs text-muted')} aria-hidden>
        <span className="flex-1 text-left">Voronka</span>
        <span className="w-14">Ochiq</span>
        <span className="hidden w-44 sm:block">Summa</span>
        <span className="hidden w-20 sm:block">Kelgan</span>
        <span className="w-24">Sotuvga yetgan</span>
        <span className="w-3.5" />
      </div>
      <ul className="divide-y divide-line-soft">
        {rows.map((r) => {
          const amount = revenueText(r.amount)
          const body = (
            <>
              <span className="flex min-w-0 flex-1 items-center gap-2 text-left">
                <span className="truncate font-medium" title={r.name}>{r.name}</span>
                {!r.is_active && <Badge variant="neutral">Nofaol</Badge>}
              </span>
              <span className="w-14"><span className="sr-only">Ochiq lidlar: </span>{r.open}</span>
              <span className="hidden w-44 truncate text-muted sm:block" title={amount === '0' ? undefined : amount}><span className="sr-only">Summa: </span>{amount === '0' ? '—' : amount}</span>
              <span className="hidden w-20 text-muted sm:block"><span className="sr-only">Davrda kelgan: </span>{r.cohort}</span>
              <span className="w-24"><span className="sr-only">Sotuvga yetgan: </span>{r.won} <span className="text-xs text-muted">({pct(r.conversion)})</span></span>
            </>
          )
          const cls = cn(COLS, 'min-h-11 py-2 text-sm')
          return (
            <li key={r.pipeline}>
              {r.is_active ? (
                <Link to={hrefOf(r.pipeline)} className={cn(cls, 'transition-colors hover:bg-panel-2/60 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none focus-visible:ring-inset')}>
                  {body}
                  <ChevronRight size={14} className="shrink-0 text-faint" aria-hidden />
                </Link>
              ) : (
                <div className={cls}>{body}<span className="w-3.5" /></div>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
