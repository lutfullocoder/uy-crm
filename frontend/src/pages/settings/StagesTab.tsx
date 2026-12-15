import { ArrowDown, ArrowUp, Archive, Check, Pencil, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { moved, useConfigList, useConfigMutations, useRealtyEnabled } from '../../api/config'
import { usePipelines } from '../../api/queries'
import type { CustomField, Stage } from '../../api/types'
import { ErrorBox, Modal, PageLoader } from '../../components/ui'
import { Badge } from '@/components/ui/badge'
import { SegmentedControl } from '@/components/ui/segmented'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { SelectField } from '@/components/ui/select-field'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

const REQS: { key: string; label: string }[] = [
  { key: 'task', label: 'Keyingi vazifa' },
  { key: 'note', label: 'Izoh' },
  { key: 'quality', label: 'Sifat belgisi' },
  { key: 'loss_reason', label: "Yo'qotish sababi" },
  { key: 'meeting', label: 'Uchrashuv' },
  { key: 'booking', label: 'Bron' },
  { key: 'sale', label: 'Sotuv' },
]

const KINDS = { open: 'Ochiq', won: 'Muvaffaqiyatli', lost: "Yo'qotilgan" } as const
const KIND_HINT = {
  open: "Lid hali jarayonda",
  won: 'Sotuv bilan yopiladi',
  lost: "Lid yo'qotilgan deb yopiladi",
} as const

/** Etap uchun tayyor ranglar (ma'lumot sifatida saqlanadi; o'zboshimcha rang ham tanlash mumkin). */
const SWATCHES = ['#635BDB', '#3B82F6', '#0EA5E9', '#14B8A6', '#22C55E', '#84CC16', '#EAB308', '#F97316', '#EF4444', '#EC4899', '#8B5CF6', '#64748B']

/** Tanlov chipi — filtr panelidagi bilan bir xil uslub. */
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none',
        on ? 'bg-accent-subtle font-medium text-primary-text ring-1 ring-primary/40 ring-inset' : 'bg-panel-2 text-muted hover:text-text',
      )}
    >
      {on && <Check size={14} aria-hidden />}
      {children}
    </button>
  )
}

function FormSection({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5 border-b border-line-soft px-5 py-4 last:border-b-0">
      <div>
        <h3 className="text-sm font-medium">{title}</h3>
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

function StageForm({ stage, pipeline, onClose }: { stage?: Stage; pipeline: number; onClose: () => void }) {
  const realty = useRealtyEnabled()
  const m = useConfigMutations<Stage>('/config/stages/')
  const fields = useConfigList<CustomField>('/config/fields/')
  const [f, setF] = useState({
    name: stage?.name ?? '',
    color: stage?.color || '#635BDB',
    kind: stage?.kind ?? 'open',
    instruction: stage?.instruction ?? '',
    requirements: stage?.requirements ?? [],
    required_fields: stage?.required_fields ?? [],
  })
  const save = stage ? m.update : m.create
  const custom = !SWATCHES.some((c) => c.toLowerCase() === f.color.toLowerCase())

  function submit(e: FormEvent) {
    e.preventDefault()
    const body = { ...f, pipeline }
    if (stage) m.update.mutate({ id: stage.id, body }, { onSuccess: onClose })
    else m.create.mutate(body, { onSuccess: onClose })
  }

  function toggle<T>(list: T[], v: T) {
    return list.includes(v) ? list.filter((x) => x !== v) : [...list, v]
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <SheetHeader>
            <SheetTitle>{stage ? 'Etapni tahrirlash' : 'Yangi etap'}</SheetTitle>
            <SheetDescription>Voronkadagi bosqich va unga o'tish qoidalari</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <FormSection title="Nomi va rangi">
              <Input aria-label="Etap nomi" placeholder="Masalan: Uchrashuv belgilandi" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required autoFocus />
              <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Rang">
                {SWATCHES.map((c) => {
                  const on = c.toLowerCase() === f.color.toLowerCase()
                  return (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={c}
                      onClick={() => setF({ ...f, color: c })}
                      className={cn('flex size-7 items-center justify-center rounded-full ring-offset-2 ring-offset-elevated transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', on && 'ring-2 ring-text')}
                      style={{ background: c }}
                    >
                      {on && <Check size={14} className="text-white" strokeWidth={3} aria-hidden />}
                    </button>
                  )
                })}
                <label
                  className={cn('relative flex size-7 cursor-pointer items-center justify-center rounded-full border border-dashed border-input text-muted ring-offset-2 ring-offset-elevated hover:text-text', custom && 'border-solid ring-2 ring-text')}
                  style={custom ? { background: f.color } : undefined}
                  title="Boshqa rang"
                >
                  {!custom && <Plus size={14} aria-hidden />}
                  <input type="color" className="absolute inset-0 cursor-pointer opacity-0" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} aria-label="Boshqa rang" />
                </label>
              </div>
            </FormSection>

            <FormSection title="Turi" hint={KIND_HINT[f.kind as keyof typeof KINDS]}>
              <SegmentedControl
                label="Etap turi"
                value={f.kind}
                onChange={(v) => setF({ ...f, kind: v as typeof f.kind })}
                items={(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((k) => ({ value: k, label: KINDS[k] }))}
              />
            </FormSection>

            <FormSection title="O'tish uchun talablar" hint="Lid bu etapga o'tkazilganda xodimdan so'raladi">
              <div className="flex flex-wrap gap-2">
                {REQS.filter((r) => realty || r.key !== 'booking').map((r) => (
                  <Chip key={r.key} on={(f.requirements as string[]).includes(r.key)} onClick={() => setF({ ...f, requirements: toggle(f.requirements as string[], r.key) as typeof f.requirements })}>
                    {r.label}
                  </Chip>
                ))}
              </div>
            </FormSection>

            {!!fields.data?.length && (
              <FormSection title="Majburiy maydonlar" hint="O'tishdan oldin to'ldirilishi shart">
                <div className="flex flex-wrap gap-2">
                  {fields.data.map((fl) => (
                    <Chip key={fl.id} on={f.required_fields.includes(fl.id)} onClick={() => setF({ ...f, required_fields: toggle(f.required_fields, fl.id) })}>
                      {fl.name}
                      {fl.section === 'office' && <span className="text-xs font-normal text-muted">· ofis</span>}
                    </Chip>
                  ))}
                </div>
                {fields.data.some((fl) => fl.section === 'office' && f.required_fields.includes(fl.id)) && (
                  <p className="rounded-lg border border-warning/25 bg-warning/10 px-3 py-2 text-xs text-warning-text">
                    Ofis maydoni tanlangan: operator uni ko'rmaydi, shuning uchun bu etapga lidni faqat ofis menejeri yoki ROP o'tkaza oladi.
                  </p>
                )}
              </FormSection>
            )}

            <FormSection title="Yo'riqnoma" hint="Xodim lid kartasida shu etapda ko'radi">
              <Textarea id="st-instr" aria-label="Yo'riqnoma" className="min-h-20" placeholder="Masalan: mijozga loyiha taqdimotini yuboring" value={f.instruction} onChange={(e) => setF({ ...f, instruction: e.target.value })} />
            </FormSection>
            {save.isError && <div className="px-5 pb-4"><ErrorBox error={save.error} /></div>}
          </div>
          <SheetFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Bekor</Button>
            <Button className="ml-auto" disabled={save.isPending || !f.name.trim()}>{stage ? 'Saqlash' : "Qo'shish"}</Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}

function ArchiveForm({ stage, stages, onClose }: { stage: Stage; stages: Stage[]; onClose: () => void }) {
  const m = useConfigMutations<Stage>('/config/stages/')
  const [to, setTo] = useState('')
  return (
    <Modal title={`«${stage.name}» etapini arxivlash`} onClose={onClose}>
      <p className="mb-4 text-sm text-muted">Bu etapdagi lidlar qaysi etapga o'tkazilsin?</p>
      <SelectField  value={to} onChange={(e) => setTo(e.target.value)} aria-label="Qaysi etapga">
        <option value="">Tanlang…</option>
        {stages.filter((s) => s.id !== stage.id).map((s) => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
      </SelectField>
      {m.action.isError && <div className="mt-2"><ErrorBox error={m.action.error} /></div>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Bekor</Button>
        <Button variant="destructive" disabled={!to || m.action.isPending} onClick={() => m.action.mutate({ id: stage.id, action: 'archive', body: { move_to: Number(to) } }, { onSuccess: onClose })}>
          Arxivlash
        </Button>
      </div>
    </Modal>
  )
}

export function StagesTab() {
  const pipelines = usePipelines()
  const pipeline = pipelines.data?.find((p) => p.is_active) ?? pipelines.data?.[0]
  const m = useConfigMutations<Stage>('/config/stages/')
  const [edit, setEdit] = useState<Stage | 'new' | null>(null)
  const [archive, setArchive] = useState<Stage | null>(null)
  if (pipelines.isPending) return <PageLoader />
  if (!pipeline) return <div className="text-sm text-muted">Voronka yo'q</div>
  const stages = pipeline.stages.filter((s) => s.is_active).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const ids = stages.map((s) => s.id)

  const kindCount = (k: keyof typeof KINDS) => stages.filter((s) => (s.kind ?? 'open') === k).length
  const reorder = (id: number, dir: -1 | 1) => {
    const n = moved(ids, id, dir)
    if (n) m.reorder.mutate({ ids: n, pipeline: pipeline.id })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium">{pipeline.name}</div>
          <div className="text-xs text-muted tabular-nums">
            {stages.length} ta etap · {kindCount('open')} ochiq · {kindCount('won')} muvaffaqiyatli · {kindCount('lost')} yo'qotilgan
          </div>
        </div>
        <Button size="sm" onClick={() => setEdit('new')}><Plus /> Etap qo'shish</Button>
      </div>
      {(m.reorder.error ?? m.update.error) && <ErrorBox error={m.reorder.error ?? m.update.error} />}
      <Card className="overflow-hidden">
        <ol className="divide-y divide-line-soft">
          {stages.map((s, idx) => {
            const kind = (s.kind ?? 'open') as keyof typeof KINDS
            const reqs = (s.requirements ?? []).map((r) => REQS.find((x) => x.key === r)?.label ?? r)
            const nFields = s.required_fields?.length ?? 0
            return (
              <li key={s.id} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-panel-2/40">
                <span className="w-5 shrink-0 text-right text-xs text-faint tabular-nums" aria-hidden>{idx + 1}</span>
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color || 'var(--color-neutral)' }} aria-hidden />
                <button type="button" onClick={() => setEdit(s)} className="min-w-0 flex-1 rounded-sm text-left focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium">{s.name}</span>
                    {kind !== 'open' && <Badge variant={kind === 'won' ? 'success' : 'danger'}>{KINDS[kind]}</Badge>}
                  </div>
                  {(reqs.length > 0 || nFields > 0) && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {reqs.map((r) => (
                        <span key={r} className="rounded-md bg-panel-2 px-1.5 py-0.5 text-xs text-muted">{r}</span>
                      ))}
                      {nFields > 0 && <span className="rounded-md bg-panel-2 px-1.5 py-0.5 text-xs text-muted">{nFields} ta majburiy maydon</span>}
                    </div>
                  )}
                </button>
                {/* Amallar: keng ekranda qator ustiga kelganda yoki fokusda ko'rinadi */}
                <div className="flex shrink-0 items-center gap-0.5 transition-opacity duration-150 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                  <Button variant="ghost" size="icon-sm" aria-label="Yuqoriga" title="Yuqoriga" disabled={idx === 0 || m.reorder.isPending} onClick={() => reorder(s.id, -1)}><ArrowUp size={14} /></Button>
                  <Button variant="ghost" size="icon-sm" aria-label="Pastga" title="Pastga" disabled={idx === stages.length - 1 || m.reorder.isPending} onClick={() => reorder(s.id, 1)}><ArrowDown size={14} /></Button>
                  <Button variant="ghost" size="icon-sm" aria-label="Tahrirlash" title="Tahrirlash" onClick={() => setEdit(s)}><Pencil size={14} /></Button>
                  <Button variant="ghost" size="icon-sm" className="hover:bg-danger/10 hover:text-danger-text" aria-label="Arxivlash" title="Arxivlash" onClick={() => setArchive(s)}><Archive size={14} /></Button>
                </div>
              </li>
            )
          })}
        </ol>
      </Card>
      <p className="text-xs text-muted">Etapni bosib tahrirlang. Tartib kanbandagi ustunlar tartibi bilan bir xil.</p>
      {edit && <StageForm stage={edit === 'new' ? undefined : edit} pipeline={pipeline.id} onClose={() => setEdit(null)} />}
      {archive && <ArchiveForm stage={archive} stages={stages} onClose={() => setArchive(null)} />}
    </div>
  )
}
