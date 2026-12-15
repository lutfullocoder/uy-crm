import { Checkbox } from '@/components/ui/checkbox'
import { ArrowDown, ArrowUp, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { moved, useConfigList, useConfigMutations } from '../../api/config'
import { usePipelines } from '../../api/queries'
import type { Script, ScriptRequest } from '../../api/types'
import { Empty, ErrorBox, Modal, Skeleton } from '../../components/ui'
import { useConfirm } from '../../components/confirmContext'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { SelectField } from '@/components/ui/select-field'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

const PATH = '/config/scripts/'

/** Suhbat skriptlari (ROP): sarlavha, matn, etap (bo'sh — umumiy, hamma etapda ko'rinadi). */
export function ScriptsTab() {
  const confirm = useConfirm()
  const [showInactive, setShowInactive] = useState(false)
  const list = useConfigList<Script>(PATH, { include_inactive: showInactive ? 1 : undefined })
  const m = useConfigMutations<Script>(PATH)
  const pipelines = usePipelines()
  const [editing, setEditing] = useState<Script | 'new' | null>(null)
  const err = m.update.error ?? m.reorder.error

  const stages = (pipelines.data ?? []).flatMap((p) => p.stages.filter((s) => s.is_active).map((s) => ({ id: s.id, name: pipelines.data!.length > 1 ? `${p.name}: ${s.name}` : s.name })))
  const stageName = (id: number | null | undefined) => (id == null ? 'Umumiy' : (stages.find((s) => s.id === id)?.name ?? `Etap #${id}`))
  const items = [...(list.data ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const activeIds = items.filter((i) => i.is_active !== false).map((i) => i.id)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">Operator lid kartasidagi «Skript» panelida joriy etap va umumiy skriptlarni ko'radi.</p>
        <Button  onClick={() => setEditing('new')}>
          <Plus size={16} /> Skript qo'shish
        </Button>
      </div>
      {err && <ErrorBox error={err} />}
      {list.isPending ? (
        <Skeleton lines={5} />
      ) : list.isError ? (
        <ErrorBox error={list.error} onRetry={() => list.refetch()} />
      ) : (
        <Card className="divide-y divide-line">
          {items.map((s) => {
            const off = s.is_active === false
            return (
              <div key={s.id} className={`flex items-start gap-2 px-4 py-2 ${off ? 'opacity-50' : ''}`}>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{s.title}</div>
                  <div className="text-xs text-muted">{stageName(s.stage)}</div>
                  <div className="mt-1 line-clamp-2 text-xs whitespace-pre-wrap text-muted">{s.body}</div>
                </div>
                {off ? (
                  <Button variant="ghost" className="p-2" aria-label={`«${s.title}» skriptini tiklash`} onClick={() => m.update.mutate({ id: s.id, body: { is_active: true } })}>
                    <RotateCcw size={14} />
                  </Button>
                ) : (
                  <>
                    <Button variant="ghost" className="p-2" aria-label={`«${s.title}» skriptini tahrirlash`} onClick={() => setEditing(s)}><Pencil size={14} /></Button>
                    <Button variant="ghost" className="p-2" aria-label="Yuqoriga" onClick={() => { const ids = moved(activeIds, s.id, -1); if (ids) m.reorder.mutate({ ids }) }}><ArrowUp size={14} /></Button>
                    <Button variant="ghost" className="p-2" aria-label="Pastga" onClick={() => { const ids = moved(activeIds, s.id, 1); if (ids) m.reorder.mutate({ ids }) }}><ArrowDown size={14} /></Button>
                    <Button
 variant="ghost" className="p-2 text-danger-text"
                      aria-label={`«${s.title}» skriptini o'chirish`}
                      onClick={async () =>
                        (await confirm({ title: `«${s.title}» o'chirilsinmi?`, message: "Skript operatorlarga ko'rinmay qoladi. «O'chirilganlarni ham ko'rsatish» orqali tiklash mumkin.", confirmLabel: "O'chirish", danger: true })) &&
                        m.update.mutate({ id: s.id, body: { is_active: false } })
                      }
                    >
                      <Trash2 size={14} />
                    </Button>
                  </>
                )}
              </div>
            )
          })}
          {!items.length && <Empty hint="Etap uchun yoki umumiy suhbat skriptini qo'shing." action={<Button variant="outline" onClick={() => setEditing('new')}>Skript qo'shish</Button>}>Skript yo'q</Empty>}
        </Card>
      )}
      <label className="flex items-center gap-2 text-xs text-muted">
        <Checkbox checked={showInactive} onCheckedChange={(v) => setShowInactive(v === true)} /> O'chirilganlarni ham ko'rsatish
      </label>
      {editing && <ScriptForm script={editing === 'new' ? null : editing} stages={stages} onClose={() => setEditing(null)} />}
    </div>
  )
}

function ScriptForm({ script, stages, onClose }: { script: Script | null; stages: { id: number; name: string }[]; onClose: () => void }) {
  const m = useConfigMutations<Script>(PATH)
  const [title, setTitle] = useState(script?.title ?? '')
  const [body, setBody] = useState(script?.body ?? '')
  const [stage, setStage] = useState(script?.stage != null ? String(script.stage) : '')
  const save = script ? m.update : m.create

  function submit(e: FormEvent) {
    e.preventDefault()
    const data: ScriptRequest = { title: title.trim(), body, stage: stage ? Number(stage) : null }
    if (script) m.update.mutate({ id: script.id, body: data }, { onSuccess: onClose })
    else m.create.mutate(data, { onSuccess: onClose })
  }

  return (
    <Modal title={script ? 'Skriptni tahrirlash' : 'Yangi skript'} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label className="mb-1.5" htmlFor="sc-title">Sarlavha *</Label>
          <Input id="sc-title"  value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div>
          <Label className="mb-1.5" htmlFor="sc-stage">Etap</Label>
          <SelectField id="sc-stage"  value={stage} onChange={(e) => setStage(e.target.value)}>
            <option value="">Umumiy (hamma etapda)</option>
            {stages.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </SelectField>
        </div>
        <div>
          <Label className="mb-1.5" htmlFor="sc-body">Matn *</Label>
          <Textarea id="sc-body" className="min-h-48" value={body} onChange={(e) => setBody(e.target.value)} required />
        </div>
        {save.isError && <ErrorBox error={save.error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Bekor</Button>
          <Button  disabled={save.isPending || !title.trim() || !body.trim()}>Saqlash</Button>
        </div>
      </form>
    </Modal>
  )
}
