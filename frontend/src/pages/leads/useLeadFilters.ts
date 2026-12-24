import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { LeadFilters } from '../../api/queries'
import { ALL_PIPELINES } from '../../lib/pipelines'

const nums = (v: string | null) => (v ? v.split(',').map(Number).filter(Boolean) : undefined)
const strs = (v: string | null) => (v ? v.split(',').filter(Boolean) : undefined)

/** Filtr kalitlari (qidiruv va saralashsiz) — "Tozalash" shularni o'chiradi. */
export const FILTER_KEYS = ['stage', 'source', 'responsible', 'office_manager', 'state', 'tag', 'task_status', 'created_from', 'created_to', 'quality', 'loss_reason', 'is_closed', 'closed_from', 'closed_to', 'stage_kind'] as const

/** Filtrlar URL'da saqlanadi — havolani ulashsa ham shu ko'rinish ochiladi. */
export function useLeadFilters() {
  const [sp, setSp] = useSearchParams()
  const filters = useMemo<LeadFilters>(
    () => ({
      q: sp.get('q') || undefined,
      stage: nums(sp.get('stage')),
      source: nums(sp.get('source')),
      responsible: sp.get('responsible') || undefined,
      office_manager: sp.get('office_manager') || undefined,
      state: strs(sp.get('state')),
      tag: nums(sp.get('tag')),
      task_status: sp.get('task_status') || undefined,
      created_from: sp.get('created_from') || undefined,
      created_to: sp.get('created_to') || undefined,
      quality: sp.get('quality') || undefined,
      loss_reason: nums(sp.get('loss_reason')),
      is_closed: sp.get('is_closed') || undefined,
      closed_from: sp.get('closed_from') || undefined,
      closed_to: sp.get('closed_to') || undefined,
      stage_kind: sp.get('stage_kind') || undefined,
      ordering: sp.get('ordering') || undefined,
    }),
    [sp],
  )
  const view = (sp.get('view') === 'list' ? 'list' : 'kanban') as 'list' | 'kanban'
  const page = Number(sp.get('page')) || 1
  // Voronka filtrlar qatoriga kirmaydi: «Tozalash» uni o'zgartirmaydi.
  const pipelineId = Number(sp.get('pipeline')) || undefined
  const allPipelines = view === 'list' && sp.get('pipeline') === ALL_PIPELINES

  function update(patch: Record<string, string | number[] | string[] | number | undefined>) {
    setSp(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(patch)) {
          const s = Array.isArray(v) ? v.join(',') : v === undefined ? '' : String(v)
          if (s) next.set(k, s)
          else next.delete(k)
        }
        if (!('page' in patch)) next.delete('page')
        return next
      },
      { replace: true },
    )
  }

  const activeCount = [
    filters.stage?.length,
    filters.source?.length,
    filters.responsible,
    filters.office_manager,
    filters.state?.length,
    filters.tag?.length,
    filters.task_status,
    filters.created_from,
    filters.created_to,
    filters.quality,
    filters.loss_reason?.length,
    filters.is_closed,
    filters.closed_from,
    filters.closed_to,
    filters.stage_kind,
  ].filter(Boolean).length

  return { filters, view, page, pipelineId, allPipelines, update, activeCount }
}
