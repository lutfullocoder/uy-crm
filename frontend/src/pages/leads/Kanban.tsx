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
import { useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import { useCustomFields } from '../../api/config'
import { useBoardLeads, useLeadSummary, useMoveLead, useStageLeads, type LeadFilters } from '../../api/queries'
import type { Lead, Paginated, Stage, StageSummary } from '../../api/types'
import { MoveDialog } from '../../components/MoveDialog'
import { needsDialog } from '../../lib/stageRules'
import { Spinner } from '../../components/ui'
import { money, shortMoney } from '../../lib/format'
import { LeadMiniCard } from './LeadMiniCard'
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

function Column({ stage, summary, filters, board, boardPending }: { stage: Stage; summary?: StageSummary; filters: LeadFilters; board: Lead[]; boardPending: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: `stage-${stage.id}`, data: { stage } })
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
    <div className="flex w-[280px] shrink-0 flex-col md:w-72">
      <div className="mb-2 rounded-lg border-t-4 bg-panel px-4 py-2 shadow-xs" style={{ borderTopColor: stage.color || 'var(--color-stage)' }}>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-semibold">{stage.name}</span>
          <span className="rounded-full bg-stage px-2 py-1 text-xs font-semibold text-on-stage">
            {summary?.count ?? board.length}
          </span>
        </div>
        <div className="mt-1 h-4 truncate text-xs text-muted tabular-nums">{total || money(0, 'USD')}</div>
      </div>
      <div
        ref={setNodeRef}
        className={`flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto rounded-lg p-1 transition ${
          isOver ? 'bg-primary/10 ring-2 ring-primary/30' : ''
        }`}
      >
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

export function Kanban({ stages, pipeline, filters }: { stages: Stage[]; pipeline: number; filters: LeadFilters }) {
  const qc = useQueryClient()
  const summary = useLeadSummary(pipeline, filters)
  const board = useBoardLeads(pipeline, filters)
  const move = useMoveLead()
  const customFields = useCustomFields()
  const [active, setActive] = useState<Lead | null>(null)
  const [dialog, setDialog] = useState<{ lead: Lead; stage: Stage; error?: unknown } | null>(null)
  const [toast, setToast] = useState<string | null>(null)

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
          else {
            setToast(err.message)
            setTimeout(() => setToast(null), 5000)
          }
        },
      },
    )
  }

  const summaryBy = new Map(summary.data?.map((s) => [s.stage, s]))
  const byStage = new Map<number, Lead[]>()
  for (const l of board.data?.results ?? []) byStage.set(l.stage.id, [...(byStage.get(l.stage.id) ?? []), l])

  return (
    <>
      <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActive(null)}>
        <div className="flex h-full gap-4 overflow-x-auto px-4 pb-4 md:px-6">
          {stages.map((s) => (
            <Column key={s.id} stage={s} summary={summaryBy.get(s.id)} filters={filters} board={byStage.get(s.id) ?? []} boardPending={board.isPending} />
          ))}
        </div>
        <DragOverlay>{active && <LeadMiniCard lead={active} dragging />}</DragOverlay>
      </DndContext>
      {dialog && <MoveDialog lead={dialog.lead} stage={dialog.stage} initialError={dialog.error} onClose={() => setDialog(null)} />}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 max-w-sm -translate-x-1/2 rounded-lg bg-text px-4 py-2 text-sm text-bg shadow-lg md:bottom-6" role="status">
          {toast}
        </div>
      )}
    </>
  )
}
