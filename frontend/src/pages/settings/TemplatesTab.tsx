import { Check, Copy, Download, FileText, Plus, Search, Upload } from 'lucide-react'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { downloadFile } from '../../api/client'
import { usePlaceholders, useTemplateMutations, useTemplates } from '../../api/contracts'
import { useProjects } from '../../api/queries'
import type { ContractTemplate, Placeholder } from '../../api/types'
import { Empty, ErrorBox, Skeleton } from '../../components/ui'
import { dateTime } from '../../lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/ui/select-field'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { FormSection } from './common'

const tag = (key: string) => `{{${key}}}`

/** Fayl tanlash maydoni: .docx nomi yoki «Fayl tanlang». */
function FilePick({ id, file, onChange }: { id: string; file: File | null; onChange: (f: File | null) => void }) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-input px-3 py-3 text-sm transition-colors hover:border-ring hover:bg-panel-2/40 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-panel-2 text-muted" aria-hidden>
        <FileText size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{file ? file.name : 'Word faylni tanlang'}</span>
        <span className="block text-xs text-muted">{file ? `${Math.max(1, Math.round(file.size / 1024))} KB` : '.docx, belgilar {{belgi}} ko\'rinishida'}</span>
      </span>
      <input id={id} type="file" accept=".docx" className="sr-only" onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
    </label>
  )
}

function NewTemplateSheet({ onClose }: { onClose: () => void }) {
  const projects = useProjects()
  const { upload } = useTemplateMutations()
  const [name, setName] = useState('')
  const [project, setProject] = useState('')
  const [file, setFile] = useState<File | null>(null)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!file) return
    const fd = new FormData()
    fd.append('name', name)
    fd.append('file', file)
    if (project) fd.append('project', project)
    upload.mutate({ fd }, { onSuccess: onClose })
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <SheetHeader>
            <SheetTitle>Yangi shablon</SheetTitle>
            <SheetDescription>Shartnoma yaratilganda belgilar o'rniga ma'lumot qo'yiladi</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <FormSection title="Nomi" htmlFor="ct-name">
              <Input id="ct-name" placeholder="Masalan: Bo'lib to'lash shartnomasi" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
            </FormSection>
            <FormSection title="Loyiha" htmlFor="ct-project" hint="Bo'sh qolsa hamma loyihalar uchun ishlatiladi">
              <SelectField id="ct-project" value={project} onChange={(e) => setProject(e.target.value)} aria-label="Loyiha">
                <option value="">Hamma loyihalar</option>
                {projects.data?.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </SelectField>
            </FormSection>
            <FormSection title="Fayl" hint={<>Boshlash uchun <button type="button" className="text-primary-text hover:underline" onClick={() => downloadFile('/contract-templates/default/')}>namuna .docx</button> ni yuklab olib tahrirlang</>}>
              <FilePick id="ct-file" file={file} onChange={setFile} />
            </FormSection>
            {upload.isError && <div className="px-5 pb-4"><ErrorBox error={upload.error} /></div>}
          </div>
          <SheetFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Bekor</Button>
            <Button className="ml-auto" disabled={upload.isPending || !file || !name.trim()}>
              <Upload /> {upload.isPending ? 'Yuklanmoqda…' : 'Yuklash'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}

function TemplateRow({ t, project, known, onReplace, onDownload, onToggle, busy }: {
  t: ContractTemplate
  project: string
  known: Set<string> | null
  onReplace: () => void
  onDownload: () => void
  onToggle: (on: boolean) => void
  busy: boolean
}) {
  const off = t.is_active === false
  // Faylda bor, lekin tizim bilmaydigan belgilar — shartnomada bo'sh qoladi.
  const unknown = known ? t.placeholders.filter((k) => !known.has(k)) : []
  return (
    <li className="group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-panel-2/40">
      <span className={cn('mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-panel-2 text-muted', off && 'opacity-60')} aria-hidden>
        <FileText size={16} />
      </span>
      <div className={cn('min-w-0 flex-1', off && 'opacity-60')}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-sm font-medium">{t.name}</span>
          <Badge variant="neutral">{project}</Badge>
          {off && <Badge variant="neutral">O'chirilgan</Badge>}
        </div>
        <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted tabular-nums">
          {t.file_name && <span className="max-w-full truncate">{t.file_name}</span>}
          <span>· {t.placeholders.length} ta belgi</span>
          <span>· {dateTime(t.updated_at)}</span>
        </div>
        {unknown.length > 0 && (
          <p className="mt-1 text-xs text-warning-text">
            Noma'lum belgi: {unknown.map((k) => <code key={k} className="mr-1 font-mono">{tag(k)}</code>)} — shartnomada bo'sh qoladi
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <div className="flex items-center gap-0.5 transition-opacity duration-150 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
          {t.file_name && (
            <Button variant="ghost" size="icon-sm" aria-label={`${t.name} — faylni yuklab olish`} title="Yuklab olish" onClick={onDownload}>
              <Download size={14} />
            </Button>
          )}
          <Button variant="ghost" size="icon-sm" aria-label={`${t.name} — faylni almashtirish`} title="Faylni almashtirish" disabled={busy} onClick={onReplace}>
            <Upload size={14} />
          </Button>
        </div>
        <Switch className="ml-2" checked={!off} disabled={busy} onCheckedChange={onToggle} aria-label={`${t.name} — ${off ? 'yoqish' : "o'chirish"}`} title={off ? 'Yoqish' : "O'chirish"} />
      </div>
    </li>
  )
}

/** Belgilar ma'lumotnomasi: qidiruv va bosilganda {{belgi}} nusxasi. */
function PlaceholderList({ items }: { items: Placeholder[] }) {
  const [q, setQ] = useState('')
  const [copied, setCopied] = useState<string | null>(null)
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    return s ? items.filter((p) => p.key.toLowerCase().includes(s) || p.label.toLowerCase().includes(s)) : items
  }, [items, q])

  function copy(key: string) {
    navigator.clipboard?.writeText(tag(key)).then(() => {
      setCopied(key)
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500)
    })
  }

  return (
    <Card className="flex flex-col overflow-hidden xl:sticky xl:top-6 xl:max-h-[calc(100dvh-8rem)]">
      <div className="space-y-2 border-b border-line px-4 py-2.5">
        <div>
          <h3 className="text-sm font-medium">Belgilar <span className="font-normal text-muted tabular-nums">{items.length}</span></h3>
          <p className="text-xs text-muted">Word faylda <code className="font-mono">{tag('belgi')}</code> ko'rinishida yozing. Bosing — nusxa olinadi.</p>
        </div>
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" aria-hidden />
          <Input className="h-8 pl-8" placeholder="Qidirish…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Belgini qidirish" />
        </div>
      </div>
      <ul className="max-h-80 min-h-0 flex-1 overflow-y-auto py-1 xl:max-h-none">
        {shown.map((p) => (
          <li key={p.key}>
            <button
              type="button"
              onClick={() => copy(p.key)}
              className="group/ph flex w-full items-center gap-2 px-4 py-1.5 text-left transition-colors hover:bg-panel-2/60 focus-visible:bg-panel-2/60 focus-visible:outline-none"
              aria-label={`${tag(p.key)} — ${p.label}, nusxa olish`}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{p.label}</span>
                <code className="block truncate font-mono text-xs text-primary-text">{p.key}</code>
              </span>
              {copied === p.key ? (
                <Check size={14} className="shrink-0 text-success-text" aria-hidden />
              ) : (
                <Copy size={14} className="shrink-0 text-muted opacity-0 transition-opacity group-hover/ph:opacity-100 group-focus-visible/ph:opacity-100" aria-hidden />
              )}
            </button>
          </li>
        ))}
        {!shown.length && <li className="px-4 py-6 text-center text-xs text-muted">Topilmadi</li>}
      </ul>
    </Card>
  )
}

/** Shartnoma shablonlari (.docx): yuklash, almashtirish, o'chirib-yoqish, belgilar ro'yxati. */
export function TemplatesTab() {
  const list = useTemplates()
  const ph = usePlaceholders()
  const projects = useProjects()
  const { upload, toggle } = useTemplateMutations()
  const [adding, setAdding] = useState(false)
  const [dlError, setDlError] = useState<unknown>(null)
  const replaceRef = useRef<HTMLInputElement>(null)
  const [replaceId, setReplaceId] = useState<number | null>(null)
  const projectName = (id?: number | null) => (id ? (projects.data?.find((p) => p.id === id)?.name ?? `#${id}`) : 'Hamma loyihalar')
  const known = useMemo(() => (ph.data ? new Set(ph.data.map((p) => p.key)) : null), [ph.data])
  const active = list.data?.filter((t) => t.is_active !== false).length ?? 0
  const sample = () => downloadFile('/contract-templates/default/').catch((e) => setDlError(e))

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
      <div className="min-w-0 space-y-4">
        {/* Bo'sh holatda tugmalar kartaning o'zida — tepada takrorlanmaydi */}
        {!!list.data?.length && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted tabular-nums">{active} ta faol shablon</p>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={sample}><Download /> Namuna .docx</Button>
              <Button size="sm" onClick={() => setAdding(true)}><Plus /> Shablon qo'shish</Button>
            </div>
          </div>
        )}

        {(toggle.error ?? upload.error ?? dlError) != null && !adding && <ErrorBox error={toggle.error ?? upload.error ?? dlError} />}

        <Card className="overflow-hidden">
          {list.isPending ? (
            <div className="p-4"><Skeleton lines={3} /></div>
          ) : list.isError ? (
            <div className="p-4"><ErrorBox error={list.error} onRetry={() => list.refetch()} /></div>
          ) : !list.data.length ? (
            <Empty
              icon={FileText}
              hint="Hozircha shartnoma namuna shablon bilan yaratiladi. Namunani yuklab oling, Word'da moslang va qo'shing."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="outline" size="sm" onClick={sample}><Download /> Namuna .docx</Button>
                  <Button variant="outline" size="sm" onClick={() => setAdding(true)}><Plus /> Shablon qo'shish</Button>
                </div>
              }
            >
              Shablon yo'q
            </Empty>
          ) : (
            <ul className="divide-y divide-line-soft">
              {list.data.map((t) => (
                <TemplateRow
                  key={t.id}
                  t={t}
                  project={projectName(t.project)}
                  known={known}
                  busy={upload.isPending || toggle.isPending}
                  onDownload={() => downloadFile(`/contract-templates/${t.id}/file/`).catch((e) => setDlError(e))}
                  onReplace={() => {
                    setReplaceId(t.id)
                    replaceRef.current?.click()
                  }}
                  onToggle={(on) => toggle.mutate({ id: t.id, is_active: on })}
                />
              ))}
            </ul>
          )}
        </Card>
        <input
          ref={replaceRef}
          type="file"
          accept=".docx"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f && replaceId) {
              const fd = new FormData()
              fd.append('file', f)
              upload.mutate({ id: replaceId, fd })
            }
            e.target.value = ''
          }}
        />
      </div>

      {ph.isError ? <ErrorBox error={ph.error} onRetry={() => ph.refetch()} /> : ph.data ? <PlaceholderList items={ph.data} /> : <Skeleton lines={6} />}

      {adding && <NewTemplateSheet onClose={() => setAdding(false)} />}
    </div>
  )
}
