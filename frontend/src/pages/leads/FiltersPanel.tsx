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
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'

interface Props {
  filters: LeadFilters
  stages: Stage[]
  showStage: boolean
  pipeline?: number
  update: (patch: Record<string, string | number[] | string[] | undefined>) => void
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Joriy filtr bo'yicha topilgan lidlar soni (pastki tugmada). */
  total: number
}

function toggle<T>(list: T[] | undefined, v: T): T[] {
  const s = new Set(list ?? [])
  if (s.has(v)) s.delete(v)
  else s.add(v)
  return [...s]
}

/** Tanlov chipi: tanlangani accent fon + ramka (DESIGN.md §5). */
function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm transition-colors duration-150 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none',
        active ? 'bg-accent-subtle font-medium text-primary-text ring-1 ring-primary/40 ring-inset' : 'bg-panel-2 text-muted hover:text-text',
      )}
    >
      {children}
    </button>
  )
}

/** Filtr bo'limi: sarlavha + (faol bo'lsa) shu bo'limni tozalash. */
function Section({ title, onClear, children }: { title: string; onClear?: () => void; children: ReactNode }) {
  return (
    <section className="space-y-2.5 border-b border-line-soft px-5 py-4 last:border-b-0">
      <div className="flex h-5 items-center justify-between">
        <h3 className="text-sm font-medium">{title}</h3>
        {onClear && (
          <button type="button" onClick={onClear} className="text-xs text-muted hover:text-text">
            Tozalash
          </button>
        )}
      </div>
      {children}
    </section>
  )
}

export function FiltersPanel({ filters, stages, showStage, pipeline, update, open, onOpenChange, total }: Props) {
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

  const clearIf = (on: boolean, patch: Record<string, undefined>) => (on ? () => update(patch) : undefined)
  const activeTags = (tags.data ?? []).filter((t) => t.is_active !== false)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Filtrlar</SheetTitle>
          <SheetDescription>O'zgarish darhol qo'llanadi</SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <Section title="Tez tanlash">
            <div className="flex flex-wrap gap-2">
              {presets.map((p) => (
                <Chip key={p.label} active={p.active} onClick={() => update({ ...CLEAR, ...p.patch })}>
                  {p.label}
                </Chip>
              ))}
            </div>
          </Section>

          {showStage && (
            <Section title="Etap" onClear={clearIf(!!filters.stage?.length, { stage: undefined })}>
              <div className="flex flex-wrap gap-2">
                {stages.map((s) => (
                  <Chip key={s.id} active={!!filters.stage?.includes(s.id)} onClick={() => update({ stage: toggle(filters.stage, s.id) })}>
                    <span className="size-1.5 shrink-0 rounded-full" style={{ background: s.color || 'var(--color-neutral)' }} aria-hidden />
                    {s.name}
                  </Chip>
                ))}
              </div>
            </Section>
          )}

          <Section title="Holat" onClear={clearIf(!!filters.state?.length, { state: undefined })}>
            <div className="flex flex-wrap gap-2">
              {Object.entries(STATE_LABELS).map(([k, l]) => (
                <Chip key={k} active={!!filters.state?.includes(k)} onClick={() => update({ state: toggle(filters.state, k) })}>
                  {l}
                </Chip>
              ))}
            </div>
          </Section>

          <Section
            title="Mas'ul, manba va vazifa"
            onClear={clearIf(!!(filters.source?.length || filters.responsible || filters.task_status), { source: undefined, responsible: undefined, task_status: undefined })}
          >
            <div className="grid gap-3">
              {isRop && (
                <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-3">
                  <Label htmlFor="f-resp" className="text-muted">Mas'ul</Label>
                  <NativeSelect id="f-resp" value={filters.responsible ?? ''} onChange={(e) => update({ responsible: e.target.value || undefined })}>
                    <option value="">Hammasi</option>
                    <option value="none">Biriktirilmagan</option>
                    {operators.map((u) => (
                      <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
                    ))}
                  </NativeSelect>
                </div>
              )}
              <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-3">
                <Label htmlFor="f-source" className="text-muted">Manba</Label>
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
              <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-3">
                <Label htmlFor="f-task" className="text-muted">Vazifa</Label>
                <NativeSelect id="f-task" value={filters.task_status ?? ''} onChange={(e) => update({ task_status: e.target.value || undefined })}>
                  <option value="">Hammasi</option>
                  <option value="has">Vazifasi bor</option>
                  <option value="none">Vazifasiz</option>
                  <option value="overdue">Muddati o'tgan</option>
                  <option value="today">Bugungi</option>
                </NativeSelect>
              </div>
            </div>
          </Section>

          <Section title="Yaratilgan sana" onClear={clearIf(!!(filters.created_from || filters.created_to), { created_from: undefined, created_to: undefined })}>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1.5 text-xs text-muted" htmlFor="f-from">Dan</Label>
                <Input id="f-from" type="date" value={filters.created_from ?? ''} onChange={(e) => update({ created_from: e.target.value || undefined })} />
              </div>
              <div>
                <Label className="mb-1.5 text-xs text-muted" htmlFor="f-to">Gacha</Label>
                <Input id="f-to" type="date" value={filters.created_to ?? ''} onChange={(e) => update({ created_to: e.target.value || undefined })} />
              </div>
            </div>
          </Section>

          <Section title="Teglar" onClear={clearIf(!!filters.tag?.length, { tag: undefined })}>
            {activeTags.length ? (
              <div className="-mx-2 space-y-0.5">
                {activeTags.map((t) => {
                  const on = !!filters.tag?.includes(t.id)
                  const n = counts.data?.get(t.id) ?? 0
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => update({ tag: toggle(filters.tag, t.id) })}
                      className={cn(
                        'flex h-9 w-full items-center gap-2.5 rounded-md px-2 text-left text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none',
                        on ? 'bg-accent-subtle font-medium text-primary-text' : 'hover:bg-panel-2',
                      )}
                    >
                      <span className="size-2 shrink-0 rounded-full" style={{ background: t.color || 'var(--color-neutral)' }} aria-hidden />
                      <span className="truncate">{t.name}</span>
                      <span className="ml-auto pl-2 text-xs text-muted tabular-nums" aria-label={`${n} ta lid`}>
                        {counts.data ? n : ''}
                      </span>
                    </button>
                  )
                })}
              </div>
            ) : (
              tags.data && <p className="text-sm text-muted">Teg yo'q</p>
            )}
          </Section>
        </div>

        <SheetFooter>
          <Button type="button" variant="ghost" onClick={() => update(CLEAR)}>
            Hammasini tozalash
          </Button>
          <Button type="button" className="ml-auto" onClick={() => onOpenChange(false)}>
            {total} ta lidni ko'rsatish
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
