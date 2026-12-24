import { AlertTriangle, ArrowRightLeft, Users } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { useLeadList, type LeadFilters } from '../../api/queries'
import type { Lead, Pipeline, Stage } from '../../api/types'
import { DataTable, type Column } from '../../components/DataTable'
import { Pagination } from '../../components/Pagination'
import { StageMenu } from '../../components/StageMenu'
import { Avatar, Empty, ErrorBox, ListSkeleton, StageBadge } from '../../components/ui'
import { dateTime, isPast, money, phone, STATE_LABELS } from '../../lib/format'
import { CallButton } from '../lead/CallFlow'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

type Selection = { ids: Set<number>; toggle: (ids: number[], on: boolean) => void }

const leadName = (l: Lead) => l.name || l.contact.full_name || 'Nomsiz mijoz'

/** Keyingi vazifa: muddati o'tgan — qizil, vazifa yo'q — sariq ogohlantirish (rang + matn + ikonka). */
function NextTask({ lead }: { lead: Lead }) {
  if (!lead.has_open_task)
    return (
      <span className="inline-flex items-center gap-1 text-warning-text">
        <AlertTriangle size={14} aria-hidden /> Vazifasiz
      </span>
    )
  const overdue = isPast(lead.next_task_due)
  return (
    <span className={cn('inline-flex items-center gap-1.5 tabular-nums', overdue ? 'text-danger-text' : 'text-muted')}>
      <span className={cn('h-1.5 w-1.5 rounded-full', overdue ? 'bg-danger' : 'bg-success')} aria-hidden />
      {overdue && <span className="sr-only">Muddati o'tgan:</span>}
      {dateTime(lead.next_task_due)}
    </span>
  )
}

export function LeadList({
  filters,
  page,
  setPage,
  setOrdering,
  stages,
  pipelines,
  selection,
  onReset,
}: {
  filters: LeadFilters
  page: number
  setPage: (p: number) => void
  setOrdering: (v: string | undefined) => void
  stages: Stage[]
  /** Hamma voronka birga ko'ringanda: etap yonida voronka nomi, etap menyusi — lidning o'z voronkasidan */
  pipelines?: Pipeline[]
  selection?: Selection
  onReset?: () => void
}) {
  const q = useLeadList(filters, page)
  const nav = useNavigate()
  const pipelineOf = (l: Lead) => pipelines?.find((p) => p.id === l.pipeline)
  const stagesOf = (l: Lead) => (pipelines ? (pipelineOf(l)?.stages ?? []).filter((s) => s.is_active) : stages)
  if (q.isPending) return <Card className="overflow-clip"><ListSkeleton rows={8} /></Card>
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />
  const { results, count } = q.data

  const columns: Column<Lead>[] = [
    {
      key: 'name',
      header: 'Mijoz',
      cell: (l) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar name={leadName(l)} seed={l.contact.id} size={28} />
          <div className="min-w-0">
            <Link to={`/leads/${l.id}`} className="block max-w-64 truncate font-medium hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none" onClick={(e) => e.stopPropagation()}>
              {leadName(l)}
            </Link>
            <div className="text-xs text-muted tabular-nums">{phone(l.contact.phones[0])}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'stage',
      header: 'Etap',
      sortKey: 'stage_changed_at',
      cell: (l) => (
        <div>
          <div className="flex items-center gap-2">
            <StageBadge name={l.stage.name} color={l.stage.color} />
            <span className="text-xs text-muted tabular-nums" title="Etapda necha kun">{l.days_in_stage} kun</span>
          </div>
          {pipelines && <div className="mt-0.5 max-w-48 truncate text-xs text-muted">{pipelineOf(l)?.name}</div>}
        </div>
      ),
    },
    { key: 'state', header: 'Holat', showFrom: 'xl', cell: (l) => <span className="text-muted">{STATE_LABELS[l.state] ?? l.state}</span> },
    { key: 'responsible', header: "Mas'ul", cell: (l) => <span className="block max-w-40 truncate text-muted">{l.responsible?.full_name ?? '—'}</span> },
    { key: 'source', header: 'Manba', showFrom: 'xl', cell: (l) => <span className="block max-w-40 truncate text-muted">{l.source?.name ?? '—'}</span> },
    { key: 'amount', header: 'Summa', sortKey: 'amount', align: 'right', cell: (l) => <span className="font-medium">{money(l.amount, l.currency)}</span> },
    { key: 'task', header: 'Keyingi vazifa', cell: (l) => <NextTask lead={l} /> },
    { key: 'activity', header: 'Oxirgi faollik', sortKey: 'last_activity_at', showFrom: '2xl', cell: (l) => <span className="text-muted tabular-nums">{dateTime(l.last_activity_at)}</span> },
    { key: 'created', header: 'Yaratilgan', sortKey: 'created_at', showFrom: 'xl', cell: (l) => <span className="text-muted tabular-nums">{dateTime(l.created_at)}</span> },
  ]

  const filtered = Object.entries(filters).some(([k, v]) => k !== 'ordering' && k !== 'pipeline' && (Array.isArray(v) ? v.length : v))

  return (
    <div className="space-y-3">
      <Card className="overflow-clip">
        <DataTable
          rows={results}
          columns={columns}
          getId={(l) => l.id}
          label="Lidlar"
          onRowClick={(l) => nav(`/leads/${l.id}`)}
          ordering={filters.ordering}
          onOrdering={setOrdering}
          selection={selection}
          rowLabel={leadName}
          busy={q.isPlaceholderData}
          rowActions={(l) => (
            <>
              <CallButton lead={l} compact />
              <StageMenu lead={l} stages={stagesOf(l)}>
                <Button variant="ghost" size="icon-sm" aria-label={`Etapni o'zgartirish: ${leadName(l)}`} title="Etapni o'zgartirish">
                  <ArrowRightLeft />
                </Button>
              </StageMenu>
            </>
          )}
          mobileRow={(l) => (
            <Link to={`/leads/${l.id}`} className="flex min-h-14 flex-col gap-1 px-4 py-3 hover:bg-panel-2/60 focus-visible:bg-panel-2 focus-visible:outline-none">
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate font-medium">{leadName(l)}</span>
                {l.amount != null && l.amount !== '' && <span className="shrink-0 text-sm font-medium tabular-nums">{money(l.amount, l.currency)}</span>}
              </div>
              {l.contact.phones[0] && <span className="text-xs text-muted tabular-nums">{phone(l.contact.phones[0])}</span>}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <StageBadge name={l.stage.name} color={l.stage.color} />
                {pipelines && <span className="max-w-40 truncate text-muted">{pipelineOf(l)?.name}</span>}
                <NextTask lead={l} />
              </div>
            </Link>
          )}
          empty={
            <Empty
              icon={Users}
              hint={filtered ? "Qidiruv yoki filtrni o'zgartiring." : "Yangi lid qo'shing yoki Excel'dan yuklang."}
              action={filtered && onReset ? <Button variant="outline" onClick={onReset}>Filtrlarni tozalash</Button> : undefined}
            >
              Lidlar topilmadi
            </Empty>
          }
        />
      </Card>
      <Pagination page={page} count={count} hasNext={!!q.data.next} onPage={setPage} />
    </div>
  )
}
