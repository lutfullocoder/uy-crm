import { X } from 'lucide-react'
import type { LeadFilters } from '../../api/queries'
import type { Stage } from '../../api/types'
import { dateOnly, STATE_LABELS } from '../../lib/format'
import { Button } from '@/components/ui/button'

const TASK: Record<string, string> = { has: 'Vazifasi bor', none: 'Vazifasiz', overdue: "Muddati o'tgan", today: 'Bugungi' }

type Patch = Record<string, string | number[] | string[] | undefined>

/** Faol filtrlar chip ko'rinishida: nima filtrlanganini ko'rsatadi, × bilan bittasini olib tashlaydi. */
export function ActiveFilters({ filters, stages, update, onClear }: { filters: LeadFilters; stages: Stage[]; update: (p: Patch) => void; onClear: () => void }) {
  const range = (a?: string, b?: string) => (a && b ? (a === b ? dateOnly(a, true) : `${dateOnly(a, true)} – ${dateOnly(b, true)}`) : a ? `${dateOnly(a, true)} dan` : `${dateOnly(b, true)} gacha`)
  const chips: { key: string; label: string; clear: Patch }[] = []
  if (filters.stage?.length)
    chips.push({ key: 'stage', label: `Etap: ${filters.stage.map((id) => stages.find((s) => s.id === id)?.name ?? id).join(', ')}`, clear: { stage: undefined } })
  if (filters.state?.length) chips.push({ key: 'state', label: `Holat: ${filters.state.map((s) => STATE_LABELS[s] ?? s).join(', ')}`, clear: { state: undefined } })
  if (filters.task_status) chips.push({ key: 'task', label: `Vazifa: ${TASK[filters.task_status] ?? filters.task_status}`, clear: { task_status: undefined } })
  if (filters.responsible) chips.push({ key: 'resp', label: "Mas'ul tanlangan", clear: { responsible: undefined } })
  if (filters.office_manager) chips.push({ key: 'om', label: 'Ofis menejeri tanlangan', clear: { office_manager: undefined } })
  if (filters.source?.length) chips.push({ key: 'source', label: `Manba: ${filters.source.length} ta`, clear: { source: undefined } })
  if (filters.tag?.length) chips.push({ key: 'tag', label: `Teg: ${filters.tag.length} ta`, clear: { tag: undefined } })
  if (filters.created_from || filters.created_to)
    chips.push({ key: 'created', label: `Yaratilgan: ${range(filters.created_from, filters.created_to)}`, clear: { created_from: undefined, created_to: undefined } })
  if (filters.closed_from || filters.closed_to)
    chips.push({ key: 'closed', label: `Yopilgan: ${range(filters.closed_from, filters.closed_to)}`, clear: { closed_from: undefined, closed_to: undefined } })
  if (filters.quality) chips.push({ key: 'quality', label: 'Sifat tanlangan', clear: { quality: undefined } })
  if (filters.loss_reason?.length) chips.push({ key: 'loss', label: `Yo'qotish sababi: ${filters.loss_reason.length} ta`, clear: { loss_reason: undefined } })
  if (filters.is_closed) chips.push({ key: 'closedf', label: filters.is_closed === 'true' ? 'Yopilganlar' : 'Ochiqlar', clear: { is_closed: undefined } })
  if (filters.stage_kind) chips.push({ key: 'kind', label: 'Etap turi tanlangan', clear: { stage_kind: undefined } })
  if (!chips.length) return null

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Faol filtrlar">
      {chips.map((c) => (
        <span key={c.key} className="inline-flex h-7 max-w-full items-center gap-1 rounded-full bg-panel-2 pr-1 pl-3 text-xs font-medium text-text">
          <span className="truncate">{c.label}</span>
          <button
            type="button"
            className="flex size-5 shrink-0 items-center justify-center rounded-full text-muted hover:bg-line hover:text-text focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none max-md:size-7"
            onClick={() => update(c.clear)}
            aria-label={`Filtrni olib tashlash: ${c.label}`}
          >
            <X size={12} />
          </button>
        </span>
      ))}
      <Button variant="ghost" size="xs" onClick={onClear}>
        Tozalash
      </Button>
    </div>
  )
}
