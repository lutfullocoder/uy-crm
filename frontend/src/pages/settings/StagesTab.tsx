import { ArrowDown, ArrowUp, Archive, Check, Copy, FileStack, Loader2, Pencil, Plus, Settings2, Sparkles, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { fieldsForPipeline, moved, useConfigList, useConfigMutations, useRealtyEnabled } from '../../api/config'
import { usePipelines, useUsers } from '../../api/queries'
import type { CustomField, Pipeline, Stage } from '../../api/types'
import { ErrorBox, Modal, PageLoader } from '../../components/ui'
import { Badge } from '@/components/ui/badge'
import { SegmentedControl } from '@/components/ui/segmented'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Chip, ColorSwatches, FormSection } from './common'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { SelectField } from '@/components/ui/select-field'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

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


function StageForm({ stage, pipeline, onClose }: { stage?: Stage; pipeline: number; onClose: () => void }) {
  const realty = useRealtyEnabled()
  const m = useConfigMutations<Stage>('/config/stages/')
  const allFields = useConfigList<CustomField>('/config/fields/')
  // Etap faqat shu voronka lidlarida ko'rinadigan maydonni talab qila oladi (backend ham tekshiradi).
  const fields = { data: allFields.data && fieldsForPipeline(allFields.data, pipeline) }
  const [f, setF] = useState({
    name: stage?.name ?? '',
    color: stage?.color || '#635BDB',
    kind: stage?.kind ?? 'open',
    instruction: stage?.instruction ?? '',
    requirements: stage?.requirements ?? [],
    required_fields: stage?.required_fields ?? [],
  })
  const save = stage ? m.update : m.create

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
              <ColorSwatches value={f.color} onChange={(c) => setF({ ...f, color: c })} />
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

const TEMPLATES = [
  { value: 'uy', label: "Ko'chmas mulk", hint: 'Uchrashuv, bron, sotuv etaplari va uy maydonlari' },
  { value: 'kurs', label: "O'quv markazi", hint: 'Sinov darsi, guruhga yozilish etaplari va kurs maydonlari' },
  { value: 'umumiy', label: 'Umumiy savdo', hint: 'Aloqa, taklif, sotuv — har qanday mahsulot uchun' },
] as const

type Mode = 'template' | 'copy' | 'blank'

/** Yangi voronka: soha shablonidan, mavjud voronkadan nusxa yoki bo'sh (Yangi lid → Sotildi / Rad etdi). */
function NewPipelineSheet({ pipelines, onClose, onCreated }: { pipelines: Pipeline[]; onClose: () => void; onCreated: (id: number) => void }) {
  const m = useConfigMutations<Pipeline>('/config/pipelines/')
  const [name, setName] = useState('')
  const [mode, setMode] = useState<Mode>('template')
  const [template, setTemplate] = useState<string>('umumiy')
  const [copyFrom, setCopyFrom] = useState<string>(pipelines[0] ? String(pipelines[0].id) : '')

  function submit(e: FormEvent) {
    e.preventDefault()
    const body = { name: name.trim(), ...(mode === 'template' && { template }), ...(mode === 'copy' && { copy_from: Number(copyFrom) }) }
    m.create.mutate(body, { onSuccess: (p) => { onCreated(p.id); onClose() } })
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <SheetHeader>
            <SheetTitle>Yangi voronka</SheetTitle>
            <SheetDescription>Alohida sotuv yo'nalishi: o'z etaplari, jamoasi va maydonlari bilan</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <FormSection title="Nomi">
              <Input aria-label="Voronka nomi" placeholder="Masalan: Ijara bo'limi" value={name} onChange={(e) => setName(e.target.value)} required autoFocus maxLength={120} />
            </FormSection>
            <FormSection title="Qanday boshlanadi">
              <SegmentedControl
                label="Boshlash usuli"
                value={mode}
                onChange={(v) => setMode(v as Mode)}
                items={[
                  { value: 'template', label: <><Sparkles /> Shablon</> },
                  { value: 'copy', label: <><Copy /> Nusxa</> },
                  { value: 'blank', label: <><FileStack /> Bo'sh</> },
                ]}
              />
              {mode === 'template' && (
                <div role="radiogroup" aria-label="Soha shabloni" className="grid gap-2">
                  {TEMPLATES.map((t) => {
                    const on = template === t.value
                    return (
                      <button
                        key={t.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setTemplate(t.value)}
                        className={cn(
                          'flex items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none',
                          on ? 'border-primary bg-accent-subtle' : 'border-line hover:bg-panel-2',
                        )}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{t.label}</span>
                          <span className="block text-xs text-muted">{t.hint}</span>
                        </span>
                        {on && <Check size={16} className="mt-0.5 shrink-0 text-primary-text" aria-hidden />}
                      </button>
                    )
                  })}
                  <p className="text-xs text-muted">Shablon maydonlari faqat shu voronkaga bog'lanadi — boshqa voronkalar o'zgarmaydi.</p>
                </div>
              )}
              {mode === 'copy' && (
                <div>
                  <Label htmlFor="pl-copy" className="mb-1.5">Qaysi voronkadan</Label>
                  <SelectField id="pl-copy" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
                    {pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </SelectField>
                  <p className="mt-1.5 text-xs text-muted">Etaplar, o'tish talablari, majburiy maydonlar va jamoa ko'chiriladi. Lidlar ko'chmaydi.</p>
                </div>
              )}
              {mode === 'blank' && <p className="text-xs text-muted">Uchta etap bilan: «Yangi lid», «Sotildi», «Rad etdi». Qolganini o'zingiz qo'shasiz.</p>}
            </FormSection>
            {m.create.isError && <div className="px-5 pb-4"><ErrorBox error={m.create.error} /></div>}
          </div>
          <SheetFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Bekor</Button>
            <Button className="ml-auto" disabled={m.create.isPending || !name.trim() || (mode === 'copy' && !copyFrom)} aria-busy={m.create.isPending}>
              {m.create.isPending && <Loader2 className="animate-spin" />} Yaratish
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}

/** Voronka sozlamasi: nomi, jamoasi (lid taqsimlanadigan operatorlar) va o'chirish. */
function PipelineSheet({ pipeline, canDelete, onClose }: { pipeline: Pipeline; canDelete: boolean; onClose: () => void }) {
  const m = useConfigMutations<Pipeline>('/config/pipelines/')
  const users = useUsers(true)
  const operators = (users.data?.results ?? []).filter((u) => u.role === 'operator')
  const [name, setName] = useState(pipeline.name)
  const [members, setMembers] = useState<number[]>(pipeline.members ?? [])
  const [confirmDelete, setConfirmDelete] = useState(false)
  const toggle = (id: number) => setMembers((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))

  function submit(e: FormEvent) {
    e.preventDefault()
    m.update.mutate({ id: pipeline.id, body: { name: name.trim(), members } }, { onSuccess: onClose })
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <SheetHeader>
            <SheetTitle>Voronka sozlamasi</SheetTitle>
            <SheetDescription>Nomi va lidlar taqsimlanadigan jamoa</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <FormSection title="Nomi">
              <Input aria-label="Voronka nomi" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
            </FormSection>
            <FormSection
              title="Jamoa"
              hint={members.length ? `${members.length} ta operator — yangi lidlar faqat ularga taqsimlanadi` : 'Hech kim tanlanmagan — lidlar hamma operatorga taqsimlanadi'}
            >
              {users.isPending ? (
                <div className="text-sm text-muted">Yuklanmoqda…</div>
              ) : operators.length ? (
                <div className="flex flex-wrap gap-2">
                  {operators.map((u) => (
                    <Chip key={u.id} on={members.includes(u.id)} onClick={() => toggle(u.id)}>
                      {u.full_name || u.username}
                      {u.accepts_leads === false && <span className="text-xs font-normal text-muted">· lid olmaydi</span>}
                    </Chip>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted">Faol operator yo'q. Ularni Xodimlar bo'limida qo'shing.</p>
              )}
              {members.length > 0 && operators.filter((u) => members.includes(u.id)).every((u) => u.accepts_leads === false) && (
                <p className="rounded-lg border border-warning/25 bg-warning/10 px-3 py-2 text-xs text-warning-text">
                  Jamoadagi hech kim lid olmaydi — yangi lidlar navbatda qoladi.
                </p>
              )}
            </FormSection>
            {canDelete && (
              <FormSection title="O'chirish" hint="Ochiq lidlari yoki ulangan integratsiyasi bo'lsa, o'chirilmaydi">
                {confirmDelete ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm">«{pipeline.name}» o'chirilsinmi?</span>
                    <Button type="button" size="sm" variant="destructive" disabled={m.remove.isPending} aria-busy={m.remove.isPending} onClick={() => m.remove.mutate(pipeline.id, { onSuccess: onClose })}>
                      {m.remove.isPending && <Loader2 className="animate-spin" />} Ha, o'chirish
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>Yo'q</Button>
                  </div>
                ) : (
                  <Button type="button" size="sm" variant="outline" className="hover:bg-danger/12 hover:text-danger-text" onClick={() => setConfirmDelete(true)}>
                    <Archive /> Voronkani o'chirish
                  </Button>
                )}
                {m.remove.isError && <ErrorBox error={m.remove.error} />}
              </FormSection>
            )}
            {m.update.isError && <div className="px-5 pb-4"><ErrorBox error={m.update.error} /></div>}
          </div>
          <SheetFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Bekor</Button>
            <Button className="ml-auto" disabled={m.update.isPending || !name.trim()} aria-busy={m.update.isPending}>
              {m.update.isPending && <Loader2 className="animate-spin" />} Saqlash
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}

export function StagesTab() {
  const pipelines = usePipelines()
  const active = (pipelines.data ?? []).filter((p) => p.is_active)
  const [selected, setSelected] = useState<number | null>(null)
  const pipeline = active.find((p) => p.id === selected) ?? active[0]
  const m = useConfigMutations<Stage>('/config/stages/')
  const [edit, setEdit] = useState<Stage | 'new' | null>(null)
  const [archive, setArchive] = useState<Stage | null>(null)
  const [creating, setCreating] = useState(false)
  const [settings, setSettings] = useState(false)
  if (pipelines.isPending) return <PageLoader />
  if (pipelines.isError) return <ErrorBox error={pipelines.error} onRetry={() => pipelines.refetch()} />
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
      {/* Voronkalar: har biri alohida sotuv yo'nalishi */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Voronkalar" className="flex min-w-0 flex-wrap gap-1.5">
          {active.map((p) => {
            const on = p.id === pipeline.id
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setSelected(p.id)}
                className={cn(
                  'h-8 max-w-56 truncate rounded-md border px-3 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none',
                  on ? 'border-primary bg-accent-subtle font-medium text-primary-text' : 'border-line bg-panel text-muted hover:bg-panel-2 hover:text-text',
                )}
              >
                {p.name}
              </button>
            )
          })}
        </div>
        <Button size="sm" variant="outline" onClick={() => setCreating(true)}><Plus /> Voronka qo'shish</Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">{pipeline.name}</span>
            <Button variant="ghost" size="icon-sm" aria-label="Voronka sozlamasi" title="Voronka sozlamasi" onClick={() => setSettings(true)}><Settings2 size={14} /></Button>
          </div>
          <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted tabular-nums">
            <span>{stages.length} ta etap · {kindCount('open')} ochiq · {kindCount('won')} muvaffaqiyatli · {kindCount('lost')} yo'qotilgan</span>
            <span aria-hidden>·</span>
            <button type="button" onClick={() => setSettings(true)} className="inline-flex items-center gap-1 rounded-sm hover:text-text focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none">
              <Users size={12} aria-hidden /> {pipeline.members?.length ? `Jamoa: ${pipeline.members.length} ta operator` : 'Jamoa: hamma operator'}
            </button>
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
                  <Button variant="ghost" size="icon-sm" className="hover:bg-danger/12 hover:text-danger-text" aria-label="Arxivlash" title="Arxivlash" onClick={() => setArchive(s)}><Archive size={14} /></Button>
                </div>
              </li>
            )
          })}
        </ol>
      </Card>
      <p className="text-xs text-muted">Etapni bosib tahrirlang. Tartib kanbandagi ustunlar tartibi bilan bir xil.</p>
      {edit && <StageForm stage={edit === 'new' ? undefined : edit} pipeline={pipeline.id} onClose={() => setEdit(null)} />}
      {archive && <ArchiveForm stage={archive} stages={stages} onClose={() => setArchive(null)} />}
      {creating && <NewPipelineSheet pipelines={active} onClose={() => setCreating(false)} onCreated={setSelected} />}
      {settings && <PipelineSheet key={pipeline.id} pipeline={pipeline} canDelete={active.length > 1} onClose={() => setSettings(false)} />}
    </div>
  )
}
