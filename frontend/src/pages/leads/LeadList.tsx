import { AlertCircle } from 'lucide-react'
import { useNavigate } from 'react-router'
import { useLeadList, type LeadFilters } from '../../api/queries'
import { Avatar, Empty, ErrorBox, PageLoader, StageBadge } from '../../components/ui'
import { dateTime, isPast, money, phone, STATE_LABELS } from '../../lib/format'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

const PAGE_SIZE = 50 // backend PAGE_SIZE

type Selection = { ids: Set<number>; toggle: (ids: number[], on: boolean) => void }

export function LeadList({ filters, page, setPage, selection }: { filters: LeadFilters; page: number; setPage: (p: number) => void; selection?: Selection }) {
  const q = useLeadList(filters, page)
  const nav = useNavigate()
  if (q.isPending) return <PageLoader variant="list" />
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />
  const { results, count } = q.data
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE))
  const pageIds = results.map((l) => l.id)
  const allOn = !!selection && pageIds.length > 0 && pageIds.every((id) => selection.ids.has(id))

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-panel-2 text-left text-xs text-muted">
            <tr>
              {selection && (
                <th className="w-10 pl-4">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={allOn}
                    onChange={(e) => selection.toggle(pageIds, e.target.checked)}
                    aria-label="Sahifadagi hamma lidni tanlash"
                  />
                </th>
              )}
              <th className="px-4 py-2 font-medium">Mijoz</th>
              <th className="px-4 py-2 font-medium">Etap</th>
              <th className="px-4 py-2 font-medium">Holat</th>
              <th className="px-4 py-2 font-medium">Mas'ul</th>
              <th className="px-4 py-2 font-medium">Manba</th>
              <th className="px-4 py-2 text-right font-medium">Summa</th>
              <th className="px-4 py-2 font-medium">Keyingi vazifa</th>
              <th className="px-4 py-2 font-medium">Yaratilgan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {results.map((l) => (
              <tr key={l.id} className={`cursor-pointer hover:bg-panel-2 ${selection?.ids.has(l.id) ? 'bg-primary/5' : ''}`} onClick={() => nav(`/leads/${l.id}`)}>
                {selection && (
                  <td className="w-10 pl-4" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={selection.ids.has(l.id)}
                      onChange={(e) => selection.toggle([l.id], e.target.checked)}
                      aria-label={`${l.name || 'Nomsiz mijoz'} — tanlash`}
                    />
                  </td>
                )}
                <td className="px-4 py-2">
                  <div className="flex items-center gap-2">
                    <Avatar name={l.name || '?'} seed={l.contact.id} size={30} />
                    <div className="min-w-0">
                      <div className="truncate font-medium">{l.name || 'Nomsiz mijoz'}</div>
                      <div className="text-xs text-muted">{phone(l.contact.phones[0])}</div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-2">
                  <StageBadge name={l.stage.name} color={l.stage.color} />
                </td>
                <td className="px-4 py-2 text-muted">{STATE_LABELS[l.state] ?? l.state}</td>
                <td className="px-4 py-2 text-muted">{l.responsible?.full_name ?? '—'}</td>
                <td className="px-4 py-2 text-muted">{l.source?.name ?? '—'}</td>
                <td className="px-4 py-2 text-right font-medium">{money(l.amount, l.currency)}</td>
                <td className="px-4 py-2">
                  {l.has_open_task ? (
                    <span className={isPast(l.next_task_due) ? 'text-danger-text' : 'text-muted'}>
                      {dateTime(l.next_task_due)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-danger-text">
                      <AlertCircle size={14} /> Vazifasiz
                    </span>
                  )}
                </td>
                <td className="px-4 py-2 text-muted">{dateTime(l.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!results.length && <Empty hint="Qidiruv yoki filtrlarni o'zgartiring, yoki «Qo'shish» bilan yangi lid kiriting.">Lidlar topilmadi</Empty>}
      </div>
      <div className="flex items-center justify-between border-t border-line px-4 py-2 text-sm text-muted">
        <span>Jami: {count}</span>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="px-2 py-1" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            ←
          </Button>
          <span>
            {page} / {pages}
          </span>
          <Button variant="outline" className="px-2 py-1" disabled={!q.data.next} onClick={() => setPage(page + 1)}>
            →
          </Button>
        </div>
      </div>
    </Card>
  )
}
