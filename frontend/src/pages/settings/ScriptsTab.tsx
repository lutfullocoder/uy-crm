import { ArrowDown, ArrowUp, Pencil, Plus, RotateCcw, ScrollText, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useConfigList, useConfigMutations } from '../../api/config'
import { usePipelines } from '../../api/queries'
import type { Script, ScriptRequest } from '../../api/types'
import { Empty, ErrorBox, Skeleton } from '../../components/ui'
import { useConfirm } from '../../components/confirmContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/ui/select-field'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { FormSection } from './common'

const PATH = '/config/scripts/'

type StageOpt = { id: number; name: string; color: string }

/** Suhbat skriptlari (ROP): sarlavha, matn, etap (bo'sh — umumiy, hamma etapda ko'rinadi). */
export function ScriptsTab() {
  const confirm = useConfirm()
  const [showInactive, setShowInactive] = useState(false)
  const list = useConfigList<Script>(PATH, { include_inactive: showInactive ? 1 : undefined })
  const m = useConfigMutations<Script>(PATH)
  const pipelines = usePipelines()
  const [editing, setEditing] = useState<Script | 'new' | null>(null)
  const [newStage, setNewStage] = useState<number | null>(null)
  const err = m.update.error ?? m.reorder.error

  const many = (pipelines.data?.length ?? 0) > 1
  const stages: StageOpt[] = (pipelines.data ?? []).flatMap((p) =>
    p.stages
      .filter((s) => s.is_active)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((s) => ({ id: s.id, name: many ? `${p.name}: ${s.name}` : s.name, color: s.color || '' })),
  )
  const items = [...(list.data ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const activeIds = items.filter((i) => i.is_active !== false).map((i) => i.id)
  const activeCount = activeIds.length

  // Guruhlar: avval umumiy, keyin voronka tartibida etaplar; arxivlangan etapdagi skriptlar oxirida.
  const known = new Set(stages.map((s) => s.id))
  const groups = [
    { key: 'common', stage: null as StageOpt | null, title: 'Umumiy', hint: 'Hamma etapda ko\'rinadi', list: items.filter((s) => s.stage == null) },
    ...stages.map((st) => ({ key: String(st.id), stage: st, title: st.name, hint: '', list: items.filter((s) => s.stage === st.id) })),
    { key: 'other', stage: null, title: 'Arxivlangan etaplar', hint: 'Etap arxivlangan — skript ko\'rinmaydi', list: items.filter((s) => s.stage != null && !known.has(s.stage)) },
  ].filter((g) => g.list.length)

  /** Tartib faqat guruh ichida: shu guruhdagi qo'shni skript bilan joy almashadi. */
  function reorder(s: Script, group: Script[], dir: -1 | 1) {
    const g = group.filter((x) => x.is_active !== false)
    const other = g[g.findIndex((x) => x.id === s.id) + dir]
    if (!other) return
    const ids = [...activeIds]
    const i = ids.indexOf(s.id)
    const j = ids.indexOf(other.id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    m.reorder.mutate({ ids })
  }

  const remove = async (s: Script) =>
    (await confirm({ title: `«${s.title}» o'chirilsinmi?`, message: "Skript operatorlarga ko'rinmay qoladi. «O'chirilganlar» orqali tiklash mumkin.", confirmLabel: "O'chirish", danger: true })) &&
    m.update.mutate({ id: s.id, body: { is_active: false } })

  const openNew = (stage: number | null = null) => {
    setNewStage(stage)
    setEditing('new')
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-md text-xs text-muted">
          Operator lid kartasidagi «Skript» panelida joriy etap va umumiy skriptlarni ko'radi.
          {activeCount > 0 && <span className="tabular-nums"> {activeCount} ta skript.</span>}
        </p>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-muted">
            <Switch size="sm" checked={showInactive} onCheckedChange={setShowInactive} />
            O'chirilganlar
          </label>
          <Button size="sm" onClick={() => openNew()}><Plus /> Skript qo'shish</Button>
        </div>
      </div>
      {err && <ErrorBox error={err} />}
      {list.isPending ? (
        <Skeleton lines={5} />
      ) : list.isError ? (
        <ErrorBox error={list.error} onRetry={() => list.refetch()} />
      ) : !items.length ? (
        <Card>
          <Empty icon={ScrollText} hint="Etap uchun yoki umumiy suhbat skriptini qo'shing — operator qo'ng'iroq paytida ko'radi." action={<Button variant="outline" size="sm" onClick={() => openNew()}><Plus /> Skript qo'shish</Button>}>
            Skript yo'q
          </Empty>
        </Card>
      ) : (
        groups.map((g) => (
          <Card key={g.key} className="overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-2.5">
              {g.stage ? (
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: g.stage.color || 'var(--color-neutral)' }} aria-hidden />
              ) : (
                <ScrollText size={14} className="shrink-0 text-muted" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-medium">{g.title}</h3>
                {g.hint && <p className="text-xs text-muted">{g.hint}</p>}
              </div>
              <span className="text-xs text-muted tabular-nums">{g.list.length}</span>
              {g.key !== 'other' && (
                <Button variant="ghost" size="icon-sm" aria-label={`${g.title} uchun skript qo'shish`} title="Shu yerga skript qo'shish" onClick={() => openNew(g.stage?.id ?? null)}>
                  <Plus size={14} />
                </Button>
              )}
            </div>
            <ul className="divide-y divide-line-soft">
              {g.list.map((s) => {
                const off = s.is_active === false
                const act = g.list.filter((x) => x.is_active !== false)
                const pos = act.findIndex((x) => x.id === s.id)
                return (
                  <li key={s.id} className={cn('group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-panel-2/40', off && 'opacity-60')}>
                    <button type="button" disabled={off} onClick={() => setEditing(s)} className="min-w-0 flex-1 rounded-sm text-left focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none disabled:cursor-default">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium">{s.title}</span>
                        {off && <Badge variant="neutral">O'chirilgan</Badge>}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs whitespace-pre-wrap text-muted">{s.body}</p>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5 transition-opacity duration-150 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                      {off ? (
                        <Button variant="ghost" size="sm" onClick={() => m.update.mutate({ id: s.id, body: { is_active: true } })}>
                          <RotateCcw size={14} /> Tiklash
                        </Button>
                      ) : (
                        <>
                          <Button variant="ghost" size="icon-sm" aria-label="Yuqoriga" title="Yuqoriga" disabled={pos === 0 || m.reorder.isPending} onClick={() => reorder(s, g.list, -1)}><ArrowUp size={14} /></Button>
                          <Button variant="ghost" size="icon-sm" aria-label="Pastga" title="Pastga" disabled={pos === act.length - 1 || m.reorder.isPending} onClick={() => reorder(s, g.list, 1)}><ArrowDown size={14} /></Button>
                          <Button variant="ghost" size="icon-sm" aria-label={`«${s.title}» skriptini tahrirlash`} title="Tahrirlash" onClick={() => setEditing(s)}><Pencil size={14} /></Button>
                          <Button variant="ghost" size="icon-sm" className="hover:bg-danger/12 hover:text-danger-text" aria-label={`«${s.title}» skriptini o'chirish`} title="O'chirish" onClick={() => remove(s)}><Trash2 size={14} /></Button>
                        </>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </Card>
        ))
      )}
      {editing && <ScriptForm script={editing === 'new' ? null : editing} initialStage={newStage} stages={stages} onClose={() => setEditing(null)} />}
    </div>
  )
}

function ScriptForm({ script, initialStage, stages, onClose }: { script: Script | null; initialStage: number | null; stages: StageOpt[]; onClose: () => void }) {
  const m = useConfigMutations<Script>(PATH)
  const [title, setTitle] = useState(script?.title ?? '')
  const [body, setBody] = useState(script?.body ?? '')
  const initial = script ? script.stage : initialStage
  const [stage, setStage] = useState(initial != null ? String(initial) : '')
  const save = script ? m.update : m.create

  function submit(e: FormEvent) {
    e.preventDefault()
    const data: ScriptRequest = { title: title.trim(), body, stage: stage ? Number(stage) : null }
    if (script) m.update.mutate({ id: script.id, body: data }, { onSuccess: onClose })
    else m.create.mutate(data, { onSuccess: onClose })
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-xl">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <SheetHeader>
            <SheetTitle>{script ? 'Skriptni tahrirlash' : 'Yangi skript'}</SheetTitle>
            <SheetDescription>Operator qo'ng'iroq paytida lid kartasida ko'radi</SheetDescription>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <FormSection title="Sarlavha" htmlFor="sc-title">
              <Input id="sc-title" placeholder="Masalan: Birinchi qo'ng'iroq" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
            </FormSection>
            <FormSection title="Qaysi etapda ko'rinadi" htmlFor="sc-stage" hint="Umumiy skript hamma etapda ko'rinadi">
              <SelectField id="sc-stage" value={stage} onChange={(e) => setStage(e.target.value)}>
                <option value="">Umumiy (hamma etapda)</option>
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </SelectField>
            </FormSection>
            <section className="flex min-h-0 flex-1 flex-col gap-2.5 px-5 py-4">
              <div className="flex items-baseline justify-between gap-2">
                <label htmlFor="sc-body" className="text-sm font-medium">Matn</label>
                <span className="text-xs text-muted tabular-nums">{body.length} belgi</span>
              </div>
              <Textarea
                id="sc-body"
                className="min-h-64 flex-1 leading-relaxed"
                placeholder={"Assalomu alaykum! Men … kompaniyasidan …\n\nBo'sh qator — yangi abzats."}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
              />
            </section>
            {save.isError && <div className="px-5 pb-4"><ErrorBox error={save.error} /></div>}
          </div>
          <SheetFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Bekor</Button>
            <Button className="ml-auto" disabled={save.isPending || !title.trim() || !body.trim()}>{script ? 'Saqlash' : "Qo'shish"}</Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}
