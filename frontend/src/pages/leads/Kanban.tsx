import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { CheckCircle2, Plus, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import { useCustomFields } from '../../api/config'
import { useBoardLeads, useLeadSummary, useMoveLead, useStageLeads, type LeadFilters } from '../../api/queries'
import type { Lead, Paginated, Stage, StageSummary } from '../../api/types'
import { MoveDialog } from '../../components/MoveDialog'
import { needsDialog } from '../../lib/stageRules'
import { Spinner } from '../../components/ui'
import { shortMoney } from '../../lib/format'
import { LeadMiniCard } from './LeadMiniCard'
import { toast } from '../../components/toast'
import { QuickAdd } from './QuickAdd'
import { Button } from '@/components/ui/button'

type Pages = InfiniteData<Paginated<Lead>>

function DraggableLead({ lead }: { lead: Lead }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: lead.id, data: { lead } })
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} className={isDragging ? 'opacity-30' : ''}>
      <Link to={`/leads/${lead.id}`} draggable={false} className="block">
        <LeadMiniCard lead={lead} />
      </Link>
    </div>
  )
}

function Column({ stage, pipeline, summary, filters, board, boardPending, onNeedsDialog }: {
  stage: Stage
  pipeline: number
  summary?: StageSummary
  filters: LeadFilters
  board: Lead[]
  boardPending: boolean
  onNeedsDialog: (lead: Lead, error: unknown) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `stage-${stage.id}`, data: { stage } })
  const [adding, setAdding] = useState(false)
  // Avval umumiy so'rovdagi lidlar; "Ko'proq" bosilsa — shu etap alohida sahifalanadi.
  const [own, setOwn] = useState(false)
  const q = useStageLeads(stage.id, filters, own)
  const ownLeads = q.data?.pages.flatMap((p) => p.results)
  const leads = own && ownLeads ? ownLeads : board
  const hasMore = own ? q.hasNextPage : (summary?.count ?? 0) > board.length
  const loadingMore = own && (q.isPending || q.isFetchingNextPage)
  const total = [summary && shortMoney(summary.amount_usd, 'USD'), summary && shortMoney(summary.amount_uzs, 'UZS')]
    .filter(Boolean)
    .join(' · ')

  return (
    // Ustun yumshoq fonda; sarlavhada etap rangidan och tus va yuqorida ingichka chiziq — ustunlar bir-biridan ajraladi.
    <div className="flex w-[280px] shrink-0 flex-col overflow-hidden rounded-xl border border-line-soft bg-panel-2/50 md:w-72 dark:bg-panel/60">
      <div
        className="border-t-2 px-3 pt-2.5 pb-2"
        style={{
          borderTopColor: stage.color || 'var(--color-neutral)',
          background: `color-mix(in oklab, ${stage.color || 'var(--color-neutral)'} 9%, transparent)`,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <span className="size-2 shrink-0 rounded-full" style={{ background: stage.color || 'var(--color-neutral)' }} aria-hidden />
            <span className="truncate text-sm font-medium">{stage.name}</span>
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <span className="text-xs font-medium text-muted tabular-nums">
              {summary?.count ?? board.length}
            </span>
            <Button variant="ghost" size="icon-xs" className="max-md:size-8" onClick={() => setAdding((v) => !v)}
              aria-expanded={adding} aria-label={`${stage.name} etapiga tez qo'shish`} title="Tez qo'shish">
              <Plus />
            </Button>
          </div>
        </div>
        <div className="mt-1 h-4 truncate text-xs text-muted tabular-nums">{total || '—'}</div>
      </div>
      <div
        ref={setNodeRef}
        className={`flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto rounded-lg p-2 transition ${
          isOver ? 'bg-accent-subtle ring-2 ring-primary/30' : ''
        }`}
      >
        {adding && <QuickAdd stage={stage} pipeline={pipeline} onClose={() => setAdding(false)} onNeedsDialog={onNeedsDialog} />}
        {boardPending && <Spinner className="mx-auto my-4" />}
        {leads.map((l) => (
          <DraggableLead key={l.id} lead={l} />
        ))}
        {hasMore && (
          <Button variant="ghost" className="text-xs" onClick={() => (own ? q.fetchNextPage() : setOwn(true))} disabled={loadingMore}>
            {loadingMore ? 'Yuklanmoqda…' : "Ko'proq ko'rsatish"}
          </Button>
        )}
      </div>
    </div>
  )
}

/** Sudrash paytida ekran pastida chiqadigan yopiq etap (amoCRM: «Успешно / Не реализовано»). */
function CloseZone({ stage }: { stage: Stage }) {
  const { setNodeRef, isOver } = useDroppable({ id: `stage-${stage.id}`, data: { stage } })
  const won = stage.kind === 'won'
  return (
    <div
      ref={setNodeRef}
      className={`flex h-16 flex-1 items-center justify-center rounded-lg border-2 border-dashed text-sm font-semibold transition ${
        won ? 'border-success/60 text-success-text' : 'border-danger/60 text-danger-text'
      } ${isOver ? (won ? 'bg-success/20' : 'bg-danger/20') : 'bg-panel'}`}
    >
      {won ? <CheckCircle2 size={18} className="mr-2" /> : <XCircle size={18} className="mr-2" />}
      {stage.name}
    </div>
  )
}

export function Kanban({ stages, pipeline, filters }: { stages: Stage[]; pipeline: number; filters: LeadFilters }) {
  const qc = useQueryClient()
  const summary = useLeadSummary(pipeline, filters)
  // Doskada faqat ochiq etaplar lidlari olinadi — yopilganlar ochiq ustunlar joyini egallamaydi.
  const openIds = stages.filter((s) => (s.kind ?? 'open') === 'open').map((s) => s.id)
  const board = useBoardLeads(pipeline, { ...filters, stage: filters.stage ?? openIds })
  const move = useMoveLead()
  const customFields = useCustomFields(pipeline)
  const [active, setActive] = useState<Lead | null>(null)
  const [dialog, setDialog] = useState<{ lead: Lead; stage: Stage; error?: unknown } | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  )

  /** Optimistik ko'chirish: kartani darhol yangi ustunga o'tkazamiz, xato bo'lsa qayta yuklanadi. */
  function moveLocally(lead: Lead, to: Stage) {
    const movedLead = { ...lead, stage: { ...lead.stage, id: to.id, name: to.name }, days_in_stage: 0 }
    qc.setQueriesData<Paginated<Lead>>({ queryKey: ['leads', 'board'] }, (d) =>
      d && { ...d, results: [movedLead, ...d.results.filter((l) => l.id !== lead.id)] },
    )
    qc.setQueriesData<Pages>({ queryKey: ['leads', 'stage', lead.stage.id] }, (d) =>
      d && { ...d, pages: d.pages.map((p) => ({ ...p, results: p.results.filter((l) => l.id !== lead.id) })) },
    )
    qc.setQueriesData<Pages>({ queryKey: ['leads', 'stage', to.id] }, (d) =>
      d && {
        ...d,
        pages: d.pages.map((p, i) =>
          i === 0 ? { ...p, results: [movedLead, ...p.results] } : p,
        ),
      },
    )
  }

  function onDragStart(e: DragStartEvent) {
    setActive((e.active.data.current as { lead: Lead }).lead)
  }

  function onDragEnd(e: DragEndEvent) {
    setActive(null)
    const lead = (e.active.data.current as { lead: Lead } | undefined)?.lead
    const stage = (e.over?.data.current as { stage: Stage } | undefined)?.stage
    if (!lead || !stage || stage.id === lead.stage.id) return
    if (needsDialog(stage, lead, customFields.data)) {
      setDialog({ lead, stage })
      return
    }
    moveLocally(lead, stage)
    move.mutate(
      { id: lead.id, body: { stage: stage.id } },
      {
        onError: (err) => {
          // Talab bajarilmagan bo'lsa (400) — to'ldirish oynasini ochamiz, aks holda xabar
          if (err instanceof ApiError && err.status === 400) setDialog({ lead, stage, error: err })
          else toast(err.message, 'error')
        },
      },
    )
  }

  const summaryBy = new Map(summary.data?.map((s) => [s.stage, s]))
  // Yopiq etaplar (sotib oldi / olmadi) ustun emas: sudraganda pastda chiqadi, soni oxirgi qatorda.
  const openStages = stages.filter((s) => (s.kind ?? 'open') === 'open')
  const closedStages = stages.filter((s) => (s.kind ?? 'open') !== 'open')
  const byStage = new Map<number, Lead[]>()
  for (const l of board.data?.results ?? []) byStage.set(l.stage.id, [...(byStage.get(l.stage.id) ?? []), l])

  return (
    <>
      <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActive(null)}>
        <div className="flex h-full gap-4 overflow-x-auto px-4 pb-4 md:px-6">
          {openStages.map((s) => (
            <Column key={s.id} stage={s} pipeline={pipeline} summary={summaryBy.get(s.id)} filters={filters} board={byStage.get(s.id) ?? []}
              boardPending={board.isPending} onNeedsDialog={(lead, error) => setDialog({ lead, stage: s, error })} />
          ))}
          {closedStages.length > 0 && (
            <div className="flex w-56 shrink-0 flex-col gap-2">
              <div className="px-1 text-xs font-medium text-muted">Yopilganlar</div>
              {closedStages.map((s) => (
                <Link
                  key={s.id}
                  to={`/leads?view=list&stage=${s.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-line bg-panel px-4 py-2 text-sm shadow-xs transition hover:border-input"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color || 'var(--color-neutral)' }} aria-hidden />
                    <span className="truncate">{s.name}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{summaryBy.get(s.id)?.count ?? 0}</span>
                </Link>
              ))}
              <p className="px-1 text-xs text-muted">Lidni yopish uchun kartani sudrang — pastda shu etaplar chiqadi.</p>
            </div>
          )}
        </div>
        {active && closedStages.length > 0 && (
          <div className="fixed inset-x-0 bottom-0 z-40 flex gap-4 border-t border-line bg-bg/95 p-4 shadow-lg backdrop-blur md:left-[var(--sidebar-w)]" aria-label="Lidni yopish">
            {closedStages.map((s) => (
              <CloseZone key={s.id} stage={s} />
            ))}
          </div>
        )}
        <DragOverlay>{active && <LeadMiniCard lead={active} dragging />}</DragOverlay>
      </DndContext>
      {dialog && <MoveDialog lead={dialog.lead} stage={dialog.stage} initialError={dialog.error} onClose={() => setDialog(null)} />}
    </>
  )
}
