import { useQuery } from '@tanstack/react-query'
import { api, listOf } from '../../api/client'
import type { Lead, Paginated } from '../../api/types'
import { Skeleton } from '../../components/ui'
import { dateOnly, dateTime, daysSince } from '../../lib/format'
import { Card } from '@/components/ui/card'

interface HistoryRow {
  id: number
  from_stage: { name: string } | null
  to_stage: { name: string }
  changed_at: string
  seconds_in_previous?: number | null
}

const countOf = (d: unknown) => (d && typeof d === 'object' && 'count' in d ? Number(d.count) : 0)

/** "Qisqa ma'lumot": bazada necha kun, manba, etap o'zgarishlari, izoh/vazifa/qo'ng'iroq soni. */
export function LeadStats({ lead }: { lead: Lead }) {
  const history = useQuery({
    queryKey: ['lead', lead.id, 'history'],
    queryFn: () => api<HistoryRow[] | Paginated<HistoryRow>>(`/leads/${lead.id}/history/`),
    select: (d) => listOf(d),
  })
  const counts = useQuery({
    queryKey: ['lead', lead.id, 'stats'],
    queryFn: async () => {
      const [notes, open, done, calls, outbound] = await Promise.all([
        api<Paginated<unknown>>('/notes/', { query: { lead: lead.id } }),
        api<Paginated<unknown>>('/tasks/', { query: { lead: lead.id, bucket: 'open' } }),
        api<Paginated<unknown>>('/tasks/', { query: { lead: lead.id, bucket: 'done' } }),
        api<Paginated<unknown>>('/telephony/calls/', { query: { lead: lead.id } }),
        api<Paginated<unknown>>('/telephony/calls/', { query: { lead: lead.id, direction: 'outbound' } }),
      ])
      return { notes: countOf(notes), open: countOf(open), done: countOf(done), calls: countOf(calls), outbound: countOf(outbound) }
    },
  })
  const rows: [string, string | number][] = [
    ['Bazada', `${daysSince(lead.created_at)} kun (${dateOnly(lead.created_at)} dan)`],
    ['Manba', lead.source?.name ?? '—'],
    ['Joriy etapda', `${lead.days_in_stage} kun`],
    ['Etap o\'zgarishlari', history.data ? history.data.length : '…'],
    ['Izohlar', counts.data?.notes ?? '…'],
    ['Vazifalar (ochiq / bajarilgan)', counts.data ? `${counts.data.open} / ${counts.data.done}` : '…'],
    ["Qo'ng'iroqlar", counts.data?.calls ?? '…'],
    ["Qo'ng'iroq urinishlari (chiquvchi)", counts.data?.outbound ?? '…'],
    ['Oxirgi harakat', dateTime(lead.last_activity_at)],
  ]

  return (
    <div className="space-y-4">
      <Card className="divide-y divide-line px-4">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2 text-sm">
            <span className="text-muted">{k}</span>
            <span className="text-right font-medium tabular-nums">{v}</span>
          </div>
        ))}
      </Card>
      <Card className="p-4">
        <h3 className="mb-2 text-sm font-semibold">Etaplar tarixi</h3>
        {history.isPending && <Skeleton lines={3} />}
        <ol className="space-y-2 text-sm">
          {history.data?.map((h) => (
            <li key={h.id} className="flex justify-between gap-2">
              <span>{h.from_stage ? `${h.from_stage.name} → ` : ''}<b>{h.to_stage.name}</b></span>
              <span className="shrink-0 text-xs text-muted">{dateTime(h.changed_at)}</span>
            </li>
          ))}
        </ol>
        {history.data && !history.data.length && <div className="text-xs text-muted">Etap o'zgarmagan</div>}
      </Card>
    </div>
  )
}
