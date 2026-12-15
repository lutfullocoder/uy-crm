import { ArrowDown, ArrowUp, Archive, Pencil, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { moved, useConfigList, useConfigMutations, useRealtyEnabled } from '../../api/config'
import { usePipelines } from '../../api/queries'
import type { CustomField, Stage } from '../../api/types'
import { ErrorBox, Modal, PageLoader, StageBadge } from '../../components/ui'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/native-select'
import { Label } from '@/components/ui/label'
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

function StageForm({ stage, pipeline, onClose }: { stage?: Stage; pipeline: number; onClose: () => void }) {
  const realty = useRealtyEnabled()
  const m = useConfigMutations<Stage>('/config/stages/')
  const fields = useConfigList<CustomField>('/config/fields/')
  const [f, setF] = useState({
    name: stage?.name ?? '',
    color: stage?.color || '#4C8BF7',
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
    <Modal title={stage ? 'Etapni tahrirlash' : 'Yangi etap'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex gap-2">
          <input type="color" className="h-10 w-12 rounded-lg border border-line p-1" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} aria-label="Rang" />
          <Input  placeholder="Nomi" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        </div>
        <div>
          <Label asChild><span className="mb-1.5">Turi</span></Label>
          <div className="flex gap-1">
            {(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((k) => (
              <Button type="button" key={k} onClick={() => setF({ ...f, kind: k })} variant={f.kind === k ? 'selected' : 'outline'} className="flex-1">
                {KINDS[k]}
              </Button>
            ))}
          </div>
        </div>
        <div>
          <Label asChild><span className="mb-1.5">O'tish uchun talablar</span></Label>
          <div className="flex flex-wrap gap-2">
            {REQS.filter((r) => realty || r.key !== 'booking').map((r) => (
              <button
                type="button"
                key={r.key}
                onClick={() => setF({ ...f, requirements: toggle(f.requirements as string[], r.key) as typeof f.requirements })}
                className={`rounded-full border px-4 py-1 text-xs ${(f.requirements as string[]).includes(r.key) ? 'border-primary bg-accent-subtle text-primary-text' : 'border-line text-muted'}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        {!!fields.data?.length && (
          <div>
            <Label asChild><span className="mb-1.5">Majburiy maydonlar</span></Label>
            <div className="flex flex-wrap gap-2">
              {fields.data.map((fl) => (
                <button
                  type="button"
                  key={fl.id}
                  onClick={() => setF({ ...f, required_fields: toggle(f.required_fields, fl.id) })}
                  className={`rounded-full border px-4 py-1 text-xs ${f.required_fields.includes(fl.id) ? 'border-primary bg-accent-subtle text-primary-text' : 'border-line text-muted'}`}
                >
                  {fl.name}
                  {fl.section === 'office' && <span className="ml-1 text-muted">· ofis</span>}
                </button>
              ))}
            </div>
            {fields.data.some((fl) => fl.section === 'office' && f.required_fields.includes(fl.id)) && (
              <p className="mt-2 rounded-lg bg-warning/12 px-4 py-2 text-xs text-warning-text">
                Ofis maydoni tanlangan: operator uni ko'rmaydi, shuning uchun bu etapga lidni faqat ofis menejeri yoki ROP o'tkaza oladi.
              </p>
            )}
          </div>
        )}
        <div>
          <Label className="mb-1.5" htmlFor="st-instr">Yo'riqnoma (xodimga ko'rinadi)</Label>
          <Textarea id="st-instr" className="min-h-16" value={f.instruction} onChange={(e) => setF({ ...f, instruction: e.target.value })} />
        </div>
        {save.isError && <ErrorBox error={save.error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Bekor</Button>
          <Button  disabled={save.isPending}>Saqlash</Button>
        </div>
      </form>
    </Modal>
  )
}

function ArchiveForm({ stage, stages, onClose }: { stage: Stage; stages: Stage[]; onClose: () => void }) {
  const m = useConfigMutations<Stage>('/config/stages/')
  const [to, setTo] = useState('')
  return (
    <Modal title={`«${stage.name}» etapini arxivlash`} onClose={onClose}>
      <p className="mb-4 text-sm text-muted">Bu etapdagi lidlar qaysi etapga o'tkazilsin?</p>
      <NativeSelect  value={to} onChange={(e) => setTo(e.target.value)} aria-label="Qaysi etapga">
        <option value="">Tanlang…</option>
        {stages.filter((s) => s.id !== stage.id).map((s) => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
      </NativeSelect>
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

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted">Voronka: <b className="text-text">{pipeline.name}</b></div>
        <Button size="sm" onClick={() => setEdit('new')}><Plus /> Etap</Button>
      </div>
      {(m.reorder.error ?? m.update.error) && <ErrorBox error={m.reorder.error ?? m.update.error} />}
      <Card className="divide-y divide-line-soft overflow-hidden">
        {stages.map((s) => (
          <div key={s.id} className="group flex min-h-12 items-center gap-2 px-4 py-2 transition-colors hover:bg-panel-2/40">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <StageBadge name={s.name} color={s.color || undefined} />
                <span className="text-xs text-muted">{KINDS[s.kind ?? 'open']}</span>
              </div>
              {!!s.requirements?.length && (
                <div className="mt-1 text-xs text-muted">Talab: {s.requirements.map((r) => REQS.find((x) => x.key === r)?.label ?? r).join(', ')}</div>
              )}
            </div>
            {/* Amallar: keng ekranda qator ustiga kelganda yoki fokusda ko'rinadi */}
            <div className="flex items-center gap-0.5 transition-opacity duration-150 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
              <Button variant="ghost" size="icon-sm" aria-label="Yuqoriga" title="Yuqoriga" onClick={() => { const n = moved(ids, s.id, -1); if (n) m.reorder.mutate({ ids: n, pipeline: pipeline.id }) }}><ArrowUp size={14} /></Button>
              <Button variant="ghost" size="icon-sm" aria-label="Pastga" title="Pastga" onClick={() => { const n = moved(ids, s.id, 1); if (n) m.reorder.mutate({ ids: n, pipeline: pipeline.id }) }}><ArrowDown size={14} /></Button>
              <Button variant="ghost" size="icon-sm" aria-label="Tahrirlash" title="Tahrirlash" onClick={() => setEdit(s)}><Pencil size={14} /></Button>
              <Button variant="ghost" size="icon-sm" className="hover:bg-danger/10 hover:text-danger-text" aria-label="Arxivlash" title="Arxivlash" onClick={() => setArchive(s)}><Archive size={14} /></Button>
            </div>
          </div>
        ))}
      </Card>
      {edit && <StageForm stage={edit === 'new' ? undefined : edit} pipeline={pipeline.id} onClose={() => setEdit(null)} />}
      {archive && <ArchiveForm stage={archive} stages={stages} onClose={() => setArchive(null)} />}
    </div>
  )
}
