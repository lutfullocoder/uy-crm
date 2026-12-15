import { useConfigList } from '../../api/config'
import type { LeadFilters } from '../../api/queries'
import { useSources, useTagCounts, useUsers } from '../../api/queries'
import type { Stage, Tag } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { todayYmd } from '../../lib/dates'
import { STATE_LABELS } from '../../lib/format'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

interface Props {
  filters: LeadFilters
  stages: Stage[]
  showStage: boolean
  pipeline?: number
  update: (patch: Record<string, string | number[] | string[] | undefined>) => void
}

function toggle<T>(list: T[] | undefined, v: T): T[] {
  const s = new Set(list ?? [])
  if (s.has(v)) s.delete(v)
  else s.add(v)
  return [...s]
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-8 rounded-full border px-4 text-xs font-medium transition ${
        active ? 'border-primary bg-accent-subtle text-primary-text' : 'border-line bg-panel text-muted hover:bg-panel-2'
      }`}
    >
      {children}
    </button>
  )
}

export function FiltersPanel({ filters, stages, showStage, pipeline, update }: Props) {
  const { hasRole } = useAuth()
  const isRop = hasRole('rop')
  const sources = useSources()
  const users = useUsers(isRop)
  const operators = users.data?.results.filter((u) => u.role === 'operator') ?? []
  const tags = useConfigList<Tag>('/config/tags/')
  const counts = useTagCounts(pipeline, filters)
  const { user } = useAuth()
  const today = todayYmd()
  const CLEAR = { stage: undefined, source: undefined, responsible: undefined, office_manager: undefined, state: undefined, tag: undefined, task_status: undefined, created_from: undefined, created_to: undefined, quality: undefined, loss_reason: undefined, is_closed: undefined, closed_from: undefined, closed_to: undefined, stage_kind: undefined }
  // Tayyor filtrlar: bir bosishda qo'llanadi, qolgan filtrlar tozalanadi.
  const presets: { label: string; patch: Record<string, string | string[] | undefined>; active: boolean }[] = [
    ...(user && !isRop ? [] : user ? [{ label: 'Mening lidlarim', patch: { responsible: String(user.id) }, active: filters.responsible === String(user.id) }] : []),
    { label: 'Yangi lidlar', patch: { state: ['new'] }, active: filters.state?.join() === 'new' },
    { label: 'Vazifasiz', patch: { task_status: 'none' }, active: filters.task_status === 'none' },
    { label: "Vazifasi muddati o'tgan", patch: { task_status: 'overdue' }, active: filters.task_status === 'overdue' },
    { label: 'Bugungi vazifalar', patch: { task_status: 'today' }, active: filters.task_status === 'today' },
    { label: 'Bugun yaratilgan', patch: { created_from: today, created_to: today }, active: filters.created_from === today && filters.created_to === today },
  ]

  return (
    <Card className="mb-4 grid max-h-[480px] gap-4 overflow-y-auto p-4 lg:grid-cols-[220px_minmax(0,1fr)_240px]">
      <div>
        <Label asChild><span className="mb-1.5">Tayyor filtrlar</span></Label>
        <div className="flex flex-wrap gap-1 lg:flex-col">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => update({ ...CLEAR, ...p.patch })}
              className={`h-9 rounded-lg px-2 text-left text-sm ${p.active ? 'bg-accent-subtle font-medium text-primary-text' : 'text-text hover:bg-panel-2'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="min-w-0 space-y-4">
      {showStage && (
        <div>
          <Label asChild><span className="mb-1.5">Etap</span></Label>
          <div className="flex flex-wrap gap-2">
            {stages.map((s) => (
              <Chip key={s.id} active={!!filters.stage?.includes(s.id)} onClick={() => update({ stage: toggle(filters.stage, s.id) })}>
                {s.name}
              </Chip>
            ))}
          </div>
        </div>
      )}
      <div>
        <Label asChild><span className="mb-1.5">Holat</span></Label>
        <div className="flex flex-wrap gap-2">
          {Object.entries(STATE_LABELS).map(([k, l]) => (
            <Chip key={k} active={!!filters.state?.includes(k)} onClick={() => update({ state: toggle(filters.state, k) })}>
              {l}
            </Chip>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <div>
          <Label className="mb-1.5" htmlFor="f-source">Manba</Label>
          <NativeSelect
            id="f-source"
            
            value={filters.source?.[0] ?? ''}
            onChange={(e) => update({ source: e.target.value ? [Number(e.target.value)] : undefined })}
          >
            <option value="">Hammasi</option>
            {sources.data?.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </NativeSelect>
        </div>
        {isRop && (
          <div>
            <Label className="mb-1.5" htmlFor="f-resp">Mas'ul</Label>
            <NativeSelect id="f-resp"  value={filters.responsible ?? ''} onChange={(e) => update({ responsible: e.target.value || undefined })}>
              <option value="">Hammasi</option>
              <option value="none">Biriktirilmagan</option>
              {operators.map((u) => (
                <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
              ))}
            </NativeSelect>
          </div>
        )}
        <div>
          <Label className="mb-1.5" htmlFor="f-task">Vazifa</Label>
          <NativeSelect id="f-task"  value={filters.task_status ?? ''} onChange={(e) => update({ task_status: e.target.value || undefined })}>
            <option value="">Hammasi</option>
            <option value="has">Vazifasi bor</option>
            <option value="none">Vazifasiz</option>
            <option value="overdue">Muddati o'tgan</option>
            <option value="today">Bugungi</option>
          </NativeSelect>
        </div>
        <div>
          <Label className="mb-1.5" htmlFor="f-from">Yaratilgan (dan)</Label>
          <Input id="f-from" type="date"  value={filters.created_from ?? ''} onChange={(e) => update({ created_from: e.target.value || undefined })} />
        </div>
        <div>
          <Label className="mb-1.5" htmlFor="f-to">Yaratilgan (gacha)</Label>
          <Input id="f-to" type="date"  value={filters.created_to ?? ''} onChange={(e) => update({ created_to: e.target.value || undefined })} />
        </div>
      </div>
      <div className="flex justify-end">
        <Button type="button" variant="ghost" onClick={() => update(CLEAR)}>
          Tozalash
        </Button>
      </div>
      </div>
      <div>
        <Label asChild><span className="mb-1.5">Teglar</span></Label>
        <div className="flex flex-wrap gap-1 lg:flex-col">
          {(tags.data ?? []).filter((t) => t.is_active !== false).map((t) => {
            const on = !!filters.tag?.includes(t.id)
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => update({ tag: toggle(filters.tag, t.id) })}
                className={`flex h-9 items-center gap-2 rounded-lg px-2 text-left text-sm ${on ? 'bg-accent-subtle font-medium text-primary-text' : 'hover:bg-panel-2'}`}
              >
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: t.color || 'var(--color-neutral)' }} aria-hidden />
                <span className="truncate">{t.name}</span>
                <span className="ml-auto pl-2 text-xs text-muted tabular-nums" aria-label={`${counts.data?.get(t.id) ?? 0} ta lid`}>
                  {counts.data ? (counts.data.get(t.id) ?? 0) : ''}
                </span>
              </button>
            )
          })}
          {tags.data && !tags.data.length && <span className="text-xs text-muted">Teg yo'q</span>}
        </div>
      </div>
    </Card>
  )
}
