import { ArrowRight, Check, Copy, FileInput, Loader2, Sheet as Sheet2, Megaphone, Pencil, Plus, RefreshCw, ScrollText, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/client'
import { useConfigList, useConfigMutations } from '../../api/config'
import { usePipelines, useSources, useUsers } from '../../api/queries'
import type { LeadForm, MetaLead, MetaPage, Paginated, Tag } from '../../api/types'
import { Empty, ErrorBox, Skeleton } from '../../components/ui'
import { dateTime } from '../../lib/format'
import { useConfirm } from '../../components/confirmContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/ui/select-field'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { Chip, FormSection, GroupCard, RowActions } from './common'
import { useCopy } from '../../lib/useCopy'
import { SegmentedControl } from '@/components/ui/segmented'
import { AppsScriptSection, FieldMapEditor } from './SheetsSetup'
import { toMap, toRows, type MapRow } from '../../lib/sheets'

function absUrl(u: string) {
  return u.startsWith('http') ? u : `${location.origin}${u}`
}

function SourceSelect({ id, value, onChange }: { id?: string; value: number | null | undefined; onChange: (v: number | null) => void }) {
  const sources = useSources()
  return (
    <SelectField id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} aria-label="Manba">
      <option value="">Manba tanlanmagan</option>
      {sources.data?.map((s) => (
        <option key={s.id} value={s.id}>{s.name}</option>
      ))}
    </SelectField>
  )
}

/** Forma teglari: shu formadan kelgan lidga avtomatik qo'yiladi. */
function TagPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const tags = useConfigList<Tag>('/config/tags/')
  const active = (tags.data ?? []).filter((t) => t.is_active !== false)
  if (tags.data && !active.length) return <p className="text-xs text-muted">Teg yo'q — «Teglar» bo'limida qo'shing.</p>
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Teglar">
      {active.map((t) => {
        const on = value.includes(t.id)
        return (
          <Chip key={t.id} on={on} onClick={() => onChange(on ? value.filter((id) => id !== t.id) : [...value, t.id])}>
            {!on && <span className="size-2 shrink-0 rounded-full" style={{ background: t.color || 'var(--color-neutral)' }} aria-hidden />}
            {t.name}
          </Chip>
        )
      })}
    </div>
  )
}

/** «Faol» qatori — o'ng paneldagi forma oxirida. */
function ActiveRow({ id, checked, onChange, hint }: { id: string; checked: boolean; onChange: (v: boolean) => void; hint: string }) {
  return (
    <section className="flex items-start justify-between gap-4 px-5 py-4">
      <label htmlFor={id} className="min-w-0">
        <span className="text-sm font-medium">Faol</span>
        <span className="block text-xs text-muted">{hint}</span>
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </section>
  )
}

/* ---------------------------------------------------------------- Sayt formalari */

type Route = { pipeline?: number | null; stage?: number | null; responsible?: number | null }

/** Yo'nalish: qaysi voronka, qaysi etapga, kimga. Bo'sh qiymatlar — sukut (asosiy voronka, birinchi etap, navbat). */
function RouteSection({ value, onChange, idPrefix }: { value: Route; onChange: (v: Route) => void; idPrefix: string }) {
  const pipelines = (usePipelines().data ?? []).filter((p) => p.is_active)
  const users = useUsers(true)
  const operators = (users.data?.results ?? []).filter((u) => u.role === 'operator')
  const pipeline = pipelines.find((p) => p.id === value.pipeline) ?? pipelines[0]
  const stages = (pipeline?.stages ?? []).filter((s) => s.is_active && (s.kind ?? 'open') === 'open').sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const team = pipeline?.members ?? []
  const picked = operators.find((u) => u.id === value.responsible)
  return (
    <FormSection title="Yo'nalish" hint="Yangi lid qaysi voronkaga, qaysi etapga va kimga tushadi. Qaytgan raqam o'z lidida qoladi">
      {pipelines.length > 1 && (
        <div>
          <label htmlFor={`${idPrefix}-pl`} className="mb-1.5 block text-xs font-medium text-muted">Voronka</label>
          <SelectField id={`${idPrefix}-pl`} value={value.pipeline ?? ''} onChange={(e) => onChange({ ...value, pipeline: e.target.value ? Number(e.target.value) : null, stage: null })}>
            <option value="">Asosiy voronka ({pipelines[0]?.name})</option>
            {pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </SelectField>
        </div>
      )}
      <div>
        <label htmlFor={`${idPrefix}-st`} className="mb-1.5 block text-xs font-medium text-muted">Kirish etapi</label>
        <SelectField id={`${idPrefix}-st`} value={value.stage ?? ''} onChange={(e) => onChange({ ...value, stage: e.target.value ? Number(e.target.value) : null })}>
          <option value="">Birinchi etap ({stages[0]?.name ?? '—'})</option>
          {stages.slice(1).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </SelectField>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-rs`} className="mb-1.5 block text-xs font-medium text-muted">Mas'ul</label>
        <SelectField id={`${idPrefix}-rs`} value={value.responsible ?? ''} onChange={(e) => onChange({ ...value, responsible: e.target.value ? Number(e.target.value) : null })}>
          <option value="">{team.length ? `Navbat bo'yicha — voronka jamoasi (${team.length})` : "Navbat bo'yicha — hamma operator"}</option>
          {operators.map((u) => <option key={u.id} value={u.id}>{u.full_name || u.username}</option>)}
        </SelectField>
        <p className="mt-1.5 text-xs text-muted">
          {picked
            ? picked.accepts_leads === false
              ? "Bu xodim hozir lid olmaydi — lidlar navbatga tushadi."
              : "Lid darhol shu xodimga beriladi (ish vaqtidan tashqarida ham). U lid olmay qo'ysa — navbatga."
            : 'Ish vaqtida eng kam band operatorga; ish vaqtidan tashqarida ertalab taqsimlanadi.'}
        </p>
      </div>
    </FormSection>
  )
}

/** Ro'yxat qatoridagi qisqa yo'nalish: «Kurs → Sinov darsi · Aziz». Sukutdagi bo'lsa — hech narsa. */
function useRouteLabel() {
  const pipelines = usePipelines().data ?? []
  const users = useUsers(true).data?.results ?? []
  return (r: Route) => {
    const p = pipelines.find((x) => x.id === r.pipeline)
    const st = p?.stages.find((x) => x.id === r.stage) ?? pipelines.flatMap((x) => x.stages).find((x) => x.id === r.stage)
    const u = users.find((x) => x.id === r.responsible)
    if (!p && !st && !u) return null
    return (
      <span className="inline-flex min-w-0 items-center gap-1">
        <ArrowRight size={12} className="shrink-0" aria-label="Yo'nalish" />
        <span className="truncate">{[p?.name, st?.name].filter(Boolean).join(' → ') || 'Asosiy voronka'}{u ? ` · ${u.full_name || u.username}` : ''}</span>
      </span>
    )
  }
}

function FormSheet({ form, onClose }: { form: Partial<LeadForm>; onClose: () => void }) {
  const confirm = useConfirm()
  const m = useConfigMutations<LeadForm>('/integrations/forms/')
  const [f, setF] = useState(form)
  const [mapRows, setMapRows] = useState<MapRow[]>(() => toRows(form.field_map as Record<string, string> | undefined))
  const { copied, copy } = useCopy()
  const sheets = (f.channel ?? 'site') === 'sheets'
  // Token yangilansa manzil ro'yxatdan qayta o'qiladi — panel ochiq qoladi. Yangi Sheets formasi saqlangach
  // ham panel ochiq qoladi: skript shu yerda beriladi.
  const live = useConfigList<LeadForm>('/integrations/forms/').data?.find((x) => x.id === f.id)
  const submitUrl = live?.submit_url ?? f.submit_url
  const url = submitUrl ? absUrl(submitUrl) : ''
  const rowsUrl = live?.rows_url ?? f.rows_url
  const savedSheets = live?.channel === 'sheets'

  function submit(e: FormEvent) {
    e.preventDefault()
    const body = { name: f.name, source: f.source ?? null, tags: f.tags ?? [], is_active: f.is_active ?? true,
      pipeline: f.pipeline ?? null, stage: f.stage ?? null, responsible: f.responsible ?? null,
      channel: f.channel ?? 'site', field_map: sheets ? toMap(mapRows) : {} }
    if (f.id) m.update.mutate({ id: f.id, body }, { onSuccess: sheets ? (saved) => setF({ ...f, ...saved }) : onClose })
    else m.create.mutate(body, { onSuccess: sheets ? (saved) => setF({ ...f, ...saved }) : onClose })
  }

  async function regenerate() {
    if (!f.id) return
    const ok = await confirm({ title: 'Token yangilansinmi?', message: sheets ? "Eski manzil darhol ishlamay qoladi — jadvaldagi skriptni yangisiga almashtirish kerak." : "Eski manzil darhol ishlamay qoladi — saytdagi formani yangi manzilga ulash kerak.", confirmLabel: 'Yangilash', danger: true })
    if (ok) m.action.mutate({ id: f.id, action: 'regenerate-token' })
  }

  const error = m.create.error ?? m.update.error ?? m.action.error
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <SheetHeader>
            <SheetTitle>{f.id ? (live?.name ?? f.name) : 'Yangi forma'}</SheetTitle>
            <SheetDescription>
              {f.id
                ? `${live?.submissions ?? f.submissions ?? 0} ta lid kelgan${(live?.last_submission_at ?? f.last_submission_at) ? ` · oxirgisi ${dateTime(live?.last_submission_at ?? f.last_submission_at)}` : ''}`
                : sheets ? "Saqlangach jadvalga qo'yiladigan skript beriladi" : "Saqlangach saytga qo'yiladigan manzil beriladi"}
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <FormSection title="Qayerdan" hint={sheets ? "Google Sheets jadvali (Google Form javoblari ham) — Apps Script yangi qatorlarni yuboradi" : 'Saytdagi forma manzilga POST yuboradi'}>
              <SegmentedControl
                label="Kanal"
                value={f.channel ?? 'site'}
                onChange={(v) => setF({ ...f, channel: v as LeadForm['channel'] })}
                items={[{ value: 'site', label: 'Sayt formasi' }, { value: 'sheets', label: 'Google Sheets' }]}
              />
            </FormSection>
            <FormSection title="Nomi" htmlFor="lf-name">
              <Input id="lf-name" placeholder={sheets ? "Masalan: Kurs arizalari jadvali" : 'Masalan: Bosh sahifa formasi'} value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.target.value })} required autoFocus={!form.id} />
            </FormSection>
            <FormSection title="Manba" htmlFor="lf-source" hint="Shu formadan kelgan lid qaysi manbadan deb yoziladi">
              <SourceSelect id="lf-source" value={f.source} onChange={(v) => setF({ ...f, source: v })} />
            </FormSection>
            <FormSection title="Teglar" hint="Kelgan lidga avtomatik qo'yiladi">
              <TagPicker value={f.tags ?? []} onChange={(v) => setF({ ...f, tags: v })} />
            </FormSection>
            {sheets && <FieldMapEditor rows={mapRows} onChange={setMapRows} />}
            <RouteSection idPrefix="lf" value={f} onChange={(r) => setF({ ...f, ...r })} />
            {sheets && savedSheets && rowsUrl && <AppsScriptSection url={absUrl(rowsUrl)} />}
            {sheets && f.id && !savedSheets && <p className="px-5 pb-4 text-xs text-muted">Saqlang — jadvalga qo'yiladigan skript shu yerda chiqadi.</p>}
            {!sheets && url && (
              <FormSection title="Yuborish manzili" hint="Saytdagi forma shu manzilga POST yuboradi — lid avtomatik yaratiladi">
                <div className="flex gap-2">
                  <Input readOnly value={url} className="min-w-0 font-mono text-xs" aria-label="Yuborish manzili" onFocus={(e) => e.target.select()} />
                  <Button type="button" variant="outline" onClick={() => copy('sheet', url)} aria-label="Manzildan nusxa olish">
                    {copied === 'sheet' ? <Check className="text-success-text" /> : <Copy />}
                    <span className="max-sm:hidden">{copied === 'sheet' ? 'Nusxa olindi' : 'Nusxa olish'}</span>
                  </Button>
                </div>
                <Button type="button" variant="ghost" size="sm" className="-ml-2 text-muted" disabled={m.action.isPending} onClick={regenerate}>
                  <RefreshCw /> Tokenni yangilash
                </Button>
              </FormSection>
            )}
            <ActiveRow id="lf-active" checked={f.is_active ?? true} onChange={(v) => setF({ ...f, is_active: v })} hint="O'chirilsa shu manzilga yuborilgan lid qabul qilinmaydi" />
            {error && <div className="px-5 pb-4"><ErrorBox error={error} /></div>}
          </div>
          <SheetFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Bekor</Button>
            <Button className="ml-auto" disabled={m.create.isPending || m.update.isPending || !f.name?.trim() || (sheets && !mapRows.some((r) => r.target === 'phone' && r.header.trim()))} aria-busy={m.create.isPending || m.update.isPending}>
              {(m.create.isPending || m.update.isPending) && <Loader2 className="animate-spin" />}
              {f.id ? 'Saqlash' : "Qo'shish"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}

function Forms() {
  const confirm = useConfirm()
  const list = useConfigList<LeadForm>('/integrations/forms/')
  const m = useConfigMutations<LeadForm>('/integrations/forms/')
  const [edit, setEdit] = useState<Partial<LeadForm> | null>(null)
  const routeLabel = useRouteLabel()
  const { copied, copy } = useCopy()
  const add = () => setEdit({ is_active: true })

  return (
    <GroupCard title="Formalar" hint="Sayt formasi yoki Google Sheets jadvalidan lid avtomatik yaratiladi" count={list.data?.length} addLabel="Forma qo'shish" onAdd={add}>
      {list.isPending ? (
        <div className="p-4"><Skeleton lines={2} /></div>
      ) : list.isError ? (
        <div className="p-4"><ErrorBox error={list.error} onRetry={() => list.refetch()} /></div>
      ) : !list.data.length ? (
        <Empty icon={FileInput} hint="Forma qo'shing — saytga qo'yiladigan manzil beriladi." action={<Button variant="outline" size="sm" onClick={add}><Plus /> Forma qo'shish</Button>}>
          Forma yo'q
        </Empty>
      ) : (
        <ul className="divide-y divide-line-soft">
          {list.data.map((f) => {
            const off = f.is_active === false
            const key = `row-${f.id}`
            return (
              <li key={f.id} className={cn('group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-panel-2/40', off && 'opacity-60')}>
                <button type="button" onClick={() => setEdit(f)} className="min-w-0 flex-1 rounded-sm text-left focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="truncate text-sm font-medium">{f.name}</span>
                    {f.channel === 'sheets' && <Badge variant="neutral"><Sheet2 size={12} aria-hidden /> Google Sheets</Badge>}
                    {off && <Badge variant="neutral">Nofaol</Badge>}
                  </div>
                  <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-muted tabular-nums">
                    <span>{f.submissions ? `${f.submissions} ta yuborilgan · oxirgisi ${dateTime(f.last_submission_at)}` : 'Hali yuborilmagan'}</span>
                    {routeLabel(f)}
                  </div>
                </button>
                <Button variant="outline" size="sm" onClick={() => copy(key, absUrl(f.submit_url))} aria-label={`${f.name} — manzildan nusxa olish`} title={absUrl(f.submit_url)}>
                  {copied === key ? <Check className="text-success-text" /> : <Copy />}
                  <span className="max-sm:hidden">{copied === key ? 'Nusxa olindi' : 'Manzil'}</span>
                </Button>
                <RowActions>
                  <Button variant="ghost" size="icon-sm" aria-label={`${f.name} — tahrirlash`} title="Tahrirlash" onClick={() => setEdit(f)}><Pencil size={14} /></Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="hover:bg-danger/12 hover:text-danger-text"
                    aria-label={`${f.name} — o'chirish`}
                    title="O'chirish"
                    onClick={async () => (await confirm({ title: `«${f.name}» o'chirilsinmi?`, message: 'Shu formadan lidlar kelmay qoladi.', confirmLabel: "O'chirish", danger: true })) && m.remove.mutate(f.id)}
                  >
                    <Trash2 size={14} />
                  </Button>
                </RowActions>
              </li>
            )
          })}
        </ul>
      )}
      {m.remove.isError && <div className="border-t border-line-soft p-4"><ErrorBox error={m.remove.error} /></div>}
      {edit && <FormSheet form={edit} onClose={() => setEdit(null)} />}
    </GroupCard>
  )
}

/* ---------------------------------------------------------------- Meta sahifalari */

function MetaSheet({ page, onClose }: { page: Partial<MetaPage>; onClose: () => void }) {
  const m = useConfigMutations<MetaPage>('/integrations/meta/pages/')
  const [f, setF] = useState<Partial<MetaPage> & { access_token?: string }>(page)

  function submit(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = { page_id: f.page_id, name: f.name, source: f.source ?? null, is_active: f.is_active ?? true,
      pipeline: f.pipeline ?? null, stage: f.stage ?? null, responsible: f.responsible ?? null }
    if (f.access_token) body.access_token = f.access_token
    if (f.id) m.update.mutate({ id: f.id, body }, { onSuccess: onClose })
    else m.create.mutate(body, { onSuccess: onClose })
  }

  const error = m.create.error ?? m.update.error
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <SheetHeader>
            <SheetTitle>{page.id ? page.name : 'Meta sahifasini ulash'}</SheetTitle>
            <SheetDescription>Facebook / Instagram Lead Ads formalaridan lidlar webhook orqali keladi</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <FormSection title="Nomi" htmlFor="mp-name">
              <Input id="mp-name" placeholder="Masalan: Kompaniya sahifasi" value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.target.value })} required autoFocus={!page.id} />
            </FormSection>
            <FormSection title="Page ID" htmlFor="mp-page" hint="Facebook sahifasi sozlamalarida ko'rsatilgan raqam">
              <Input id="mp-page" className="font-mono" inputMode="numeric" value={f.page_id ?? ''} onChange={(e) => setF({ ...f, page_id: e.target.value })} required />
            </FormSection>
            <FormSection
              title="Access token"
              htmlFor="mp-token"
              hint={page.id ? (page.has_token ? "Token saqlangan. O'zgartirmaslik uchun bo'sh qoldiring" : "Token yo'q — lidlar kelmaydi") : 'Sahifaning Page access tokeni'}
            >
              <Input
                id="mp-token"
                className="font-mono"
                type="password"
                autoComplete="off"
                placeholder={page.id && page.has_token ? '••••••••' : undefined}
                value={f.access_token ?? ''}
                onChange={(e) => setF({ ...f, access_token: e.target.value })}
                required={!page.id}
              />
            </FormSection>
            <FormSection title="Manba" htmlFor="mp-source" hint="Shu sahifadan kelgan lid qaysi manbadan deb yoziladi">
              <SourceSelect id="mp-source" value={f.source} onChange={(v) => setF({ ...f, source: v })} />
            </FormSection>
            <RouteSection idPrefix="mp" value={f} onChange={(r) => setF({ ...f, ...r })} />
            <ActiveRow id="mp-active" checked={f.is_active ?? true} onChange={(v) => setF({ ...f, is_active: v })} hint="O'chirilsa shu sahifadan lid yaratilmaydi" />
            {error && <div className="px-5 pb-4"><ErrorBox error={error} /></div>}
          </div>
          <SheetFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Bekor</Button>
            <Button className="ml-auto" disabled={m.create.isPending || m.update.isPending || !f.name?.trim() || !f.page_id?.trim()}>{page.id ? 'Saqlash' : 'Ulash'}</Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}

function MetaPages() {
  const confirm = useConfirm()
  const list = useConfigList<MetaPage>('/integrations/meta/pages/')
  const m = useConfigMutations<MetaPage>('/integrations/meta/pages/')
  const [edit, setEdit] = useState<Partial<MetaPage> | null>(null)
  const routeLabel = useRouteLabel()
  const add = () => setEdit({ is_active: true })

  return (
    <GroupCard title="Meta sahifalari" hint="Facebook va Instagram Lead Ads" count={list.data?.length} addLabel="Sahifa ulash" onAdd={add}>
      {list.isPending ? (
        <div className="p-4"><Skeleton lines={2} /></div>
      ) : list.isError ? (
        <div className="p-4"><ErrorBox error={list.error} onRetry={() => list.refetch()} /></div>
      ) : !list.data.length ? (
        <Empty icon={Megaphone} hint="Sahifani ulang — Lead Ads formalaridan lidlar o'zi tushadi." action={<Button variant="outline" size="sm" onClick={add}><Plus /> Sahifa ulash</Button>}>
          Ulangan sahifa yo'q
        </Empty>
      ) : (
        <ul className="divide-y divide-line-soft">
          {list.data.map((p) => {
            const off = p.is_active === false
            return (
              <li key={p.id} className={cn('group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-panel-2/40', off && 'opacity-60')}>
                <button type="button" onClick={() => setEdit(p)} className="min-w-0 flex-1 rounded-sm text-left focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="truncate text-sm font-medium">{p.name}</span>
                    {off ? <Badge variant="neutral">Nofaol</Badge> : !p.has_token && <Badge variant="danger">Token yo'q</Badge>}
                  </div>
                  <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-muted">
                    <span className="font-mono">ID {p.page_id}</span>
                    {routeLabel(p)}
                  </div>
                </button>
                <RowActions>
                  <Button variant="ghost" size="icon-sm" aria-label={`${p.name} — tahrirlash`} title="Tahrirlash" onClick={() => setEdit(p)}><Pencil size={14} /></Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="hover:bg-danger/12 hover:text-danger-text"
                    aria-label={`${p.name} — o'chirish`}
                    title="O'chirish"
                    onClick={async () => (await confirm({ title: `«${p.name}» o'chirilsinmi?`, message: 'Shu Facebook sahifasidan lidlar kelmay qoladi.', confirmLabel: "O'chirish", danger: true })) && m.remove.mutate(p.id)}
                  >
                    <Trash2 size={14} />
                  </Button>
                </RowActions>
              </li>
            )
          })}
        </ul>
      )}
      {m.remove.isError && <div className="border-t border-line-soft p-4"><ErrorBox error={m.remove.error} /></div>}
      {edit && <MetaSheet page={edit} onClose={() => setEdit(null)} />}
    </GroupCard>
  )
}

/* ---------------------------------------------------------------- Meta jurnali */

const META_STATUS: Record<string, { label: string; variant: 'neutral' | 'success' | 'danger' | 'info' }> = {
  pending: { label: 'Kutilmoqda', variant: 'info' },
  done: { label: 'Lid yaratildi', variant: 'success' },
  failed: { label: 'Xato', variant: 'danger' },
  skipped: { label: "O'tkazib yuborildi", variant: 'neutral' },
}

function MetaLeads() {
  const qc = useQueryClient()
  const [status, setStatus] = useState('')
  const q = useQuery({
    queryKey: ['config', 'meta-leads', status],
    queryFn: () => api<Paginated<MetaLead>>('/integrations/meta/leads/', { query: { status: status || undefined } }),
  })
  const retry = useMutation({
    mutationFn: (id: number) => api(`/integrations/meta/leads/${id}/retry/`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['config', 'meta-leads'] }),
  })

  return (
    <GroupCard
      title="Meta jurnali"
      hint="Meta'dan kelgan har bir lid va uning holati"
      actions={
        <SelectField className="h-8 w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Holat bo'yicha">
          <option value="">Hammasi</option>
          {Object.entries(META_STATUS).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </SelectField>
      }
    >
      {q.isPending ? (
        <div className="p-4"><Skeleton lines={3} /></div>
      ) : q.isError ? (
        <div className="p-4"><ErrorBox error={q.error} onRetry={() => q.refetch()} /></div>
      ) : !q.data.results.length ? (
        <Empty icon={ScrollText} hint={status ? 'Boshqa holatni tanlang.' : "Sahifa ulangach, kelgan lidlar shu yerda ko'rinadi."}>
          {status ? `«${META_STATUS[status]?.label}» holatida yozuv yo'q` : "Hali lid kelmagan"}
        </Empty>
      ) : (
        <ul className="divide-y divide-line-soft">
          {q.data.results.map((l) => {
            const st = META_STATUS[l.status ?? '']
            return (
              <li key={l.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Badge variant={st?.variant ?? 'neutral'}>{st?.label ?? l.status}</Badge>
                    <span className="truncate font-mono text-xs text-muted">{l.leadgen_id}</span>
                  </div>
                  <div className="mt-1 text-xs text-muted tabular-nums">
                    {dateTime(l.created_at)}
                    {l.attempts ? ` · ${l.attempts} urinish` : ''}
                  </div>
                  {l.error && <div className="mt-0.5 line-clamp-2 text-xs text-danger-text">{l.error}</div>}
                </div>
                {l.lead && (
                  <Button asChild variant="ghost" size="sm">
                    <Link to={`/leads/${l.lead}`}>Lid #{l.lead}</Link>
                  </Button>
                )}
                {l.status === 'failed' && (
                  <Button variant="outline" size="sm" disabled={retry.isPending} onClick={() => retry.mutate(l.id)} aria-label={`${l.leadgen_id} — qayta urinish`} title="Qayta urinish">
                    <RefreshCw /> <span className="max-sm:hidden">Qayta urinish</span>
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {retry.isError && <div className="border-t border-line-soft p-4"><ErrorBox error={retry.error} /></div>}
    </GroupCard>
  )
}

export function IntegrationsTab() {
  return (
    <div className="max-w-3xl space-y-4">
      <Forms />
      <MetaPages />
      <MetaLeads />
    </div>
  )
}
