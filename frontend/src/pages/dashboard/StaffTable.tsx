import { ArrowDown } from 'lucide-react'
import { useState } from 'react'
import type { StaffRow } from '../../api/types'
import { ROLE_LABELS } from '../../lib/format'
import { pct, revenueText } from './format'
import { Card } from '@/components/ui/card'

type SortKey = 'sales' | 'leads' | 'calls_outbound' | 'meetings' | 'bookings' | 'conversion' | 'overdue_tasks'

const COLS: { label: string; key?: SortKey }[] = [
  { label: 'Xodim' },
  { label: 'Lidlar', key: 'leads' },
  { label: "Qo'ng'iroq (chiq./javob)", key: 'calls_outbound' },
  { label: 'Suhbat' },
  { label: 'Uchrashuv', key: 'meetings' },
  { label: 'Bron', key: 'bookings' },
  { label: 'Sotuv / reja', key: 'sales' },
  { label: 'Tushum' },
  { label: 'Konversiya', key: 'conversion' },
  { label: "Muddati o'tgan", key: 'overdue_tasks' },
]

/** Xodimlar reytingi: ustun sarlavhasi bosilsa shu bo'yicha saralanadi. */
export function StaffTable({ rows, onPick, title = 'Xodimlar reytingi' }: { rows: StaffRow[]; onPick?: (user: number) => void; title?: string }) {
  const [sort, setSort] = useState<SortKey>('sales')
  const sorted = [...rows].sort((a, b) => (Number(b[sort]) || 0) - (Number(a[sort]) || 0) || b.meetings - a.meetings)
  return (
    <Card className="overflow-hidden">
      <h3 className="border-b border-line px-4 py-3 text-sm font-semibold">{title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm tabular-nums">
          <thead className="border-b border-line text-left text-xs text-muted">
            <tr>
              {COLS.map((c) => (
                <th key={c.label} className="h-9 px-4 font-medium whitespace-nowrap" aria-sort={c.key === sort ? 'descending' : undefined}>
                  {c.key ? (
                    <button className={`inline-flex items-center gap-1 hover:text-text ${c.key === sort ? 'text-text' : ''}`} onClick={() => setSort(c.key!)}>
                      {c.label} {c.key === sort && <ArrowDown size={12} />}
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {sorted.map((r) => (
              <tr key={r.user} className={onPick ? 'h-12 cursor-pointer transition-colors hover:bg-panel-2/60' : 'h-12'} onClick={() => onPick?.(r.user)}>
                <td className="px-4 py-2">
                  <div className="font-medium">{r.name}</div>
                  <div className="text-xs text-muted">{ROLE_LABELS[r.role] ?? r.role}</div>
                </td>
                <td className="px-4 py-2">{r.leads}</td>
                <td className="px-4 py-2">{r.calls_outbound} / {r.calls_answered}</td>
                <td className="px-4 py-2">{r.talk_minutes} daq</td>
                <td className="px-4 py-2">{r.meetings}</td>
                <td className="px-4 py-2">{r.bookings}</td>
                <td className="px-4 py-2">
                  {r.sales}
                  {r.plan_sales != null && <span className="text-xs text-muted"> / {r.plan_sales} ({pct(r.plan_pct)})</span>}
                </td>
                <td className="px-4 py-2">{revenueText(r.revenue)}</td>
                <td className="px-4 py-2">{pct(r.conversion)}</td>
                <td className={`px-4 py-2 ${r.overdue_tasks ? 'font-medium text-danger-text' : ''}`}>{r.overdue_tasks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <div className="p-4 text-sm text-muted">Ma'lumot yo'q</div>}
    </Card>
  )
}
