import { Checkbox } from '@/components/ui/checkbox'
import { Copy, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/client'
import { useConfigList, useConfigMutations } from '../../api/config'
import { useSources } from '../../api/queries'
import type { LeadForm, MetaLead, MetaPage, Paginated, Tag } from '../../api/types'
import { Empty, ErrorBox, Modal } from '../../components/ui'
import { dateTime } from '../../lib/format'
import { useConfirm } from '../../components/confirmContext'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/ui/select-field'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

function SourceSelect({ value, onChange }: { value: number | null | undefined; onChange: (v: number | null) => void }) {
  const sources = useSources()
  return (
    <SelectField  value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} aria-label="Manba">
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
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm text-muted">Lidga qo'yiladigan teglar</legend>
      <div className="flex flex-wrap gap-1">
        {active.map((t) => {
          const on = value.includes(t.id)
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((id) => id !== t.id) : [...value, t.id])}
              className={`flex h-9 items-center gap-2 rounded-lg border px-2 text-sm ${on ? 'border-primary bg-accent-subtle font-medium text-primary-text' : 'border-line hover:bg-panel-2'}`}
            >
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: t.color || 'var(--color-neutral)' }} aria-hidden />
              {t.name}
            </button>
          )
        })}
        {tags.data && !active.length && <span className="text-xs text-muted">Teg yo'q</span>}
      </div>
    </fieldset>
  )
}

function absUrl(u: string) {
  return u.startsWith('http') ? u : `${location.origin}${u}`
}

function Forms() {
  const confirm = useConfirm()
  const list = useConfigList<LeadForm>('/integrations/forms/')
  const m = useConfigMutations<LeadForm>('/integrations/forms/')
  const [edit, setEdit] = useState<Partial<LeadForm> | null>(null)
  const [copied, setCopied] = useState<number | null>(null)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!edit) return
    const body = { name: edit.name, source: edit.source ?? null, tags: edit.tags ?? [], is_active: edit.is_active ?? true }
    if (edit.id) m.update.mutate({ id: edit.id, body }, { onSuccess: () => setEdit(null) })
    else m.create.mutate(body, { onSuccess: () => setEdit(null) })
  }

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold">Sayt formalari</h3>
          <p className="text-xs text-muted">Saytdagi forma shu manzilga POST yuboradi — lid avtomatik yaratiladi.</p>
        </div>
        <Button  onClick={() => setEdit({ is_active: true })}><Plus size={16} /> Forma</Button>
      </div>
      <Card className="divide-y divide-line">
        {list.data?.map((f) => (
          <div key={f.id} className={`px-4 py-2 text-sm ${f.is_active === false ? 'opacity-50' : ''}`}>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{f.name}</div>
                <div className="text-xs text-muted">
                  {f.submissions} ta yuborilgan · oxirgisi {dateTime(f.last_submission_at)}
                </div>
              </div>
              <Button variant="ghost" className="p-2" onClick={() => setEdit(f)} aria-label="Tahrirlash"><Pencil size={14} /></Button>
              <Button variant="ghost" className="p-2" title="Tokenni yangilash (eski manzil ishlamay qoladi)" aria-label="Tokenni yangilash" onClick={async () => (await confirm({ title: 'Token yangilansinmi?', message: "Eski manzil darhol ishlamay qoladi — saytdagi formani yangi manzilga ulash kerak.", confirmLabel: 'Yangilash', danger: true })) && m.action.mutate({ id: f.id, action: 'regenerate-token' })}><RefreshCw size={14} /></Button>
              <Button variant="ghost" className="p-2 text-danger-text" onClick={async () => (await confirm({ title: "Forma o'chirilsinmi?", message: "Shu formadan lidlar kelmay qoladi.", confirmLabel: "O'chirish", danger: true })) && m.remove.mutate(f.id)} aria-label="O'chirish"><Trash2 size={14} /></Button>
            </div>
            <button
              className="mt-1 flex w-full items-center gap-2 truncate rounded bg-panel-2 px-2 py-1 text-left font-mono text-xs text-muted hover:bg-panel-2"
              onClick={() => navigator.clipboard?.writeText(absUrl(f.submit_url)).then(() => setCopied(f.id))}
              title="Nusxa olish"
            >
              <Copy size={12} className="shrink-0" /> <span className="truncate">{absUrl(f.submit_url)}</span>
              {copied === f.id && <span className="ml-auto shrink-0 font-sans text-success-text">nusxa olindi</span>}
            </button>
          </div>
        ))}
        {list.data && !list.data.length && <Empty>Forma yo'q</Empty>}
      </Card>
      {(m.action.error ?? m.remove.error) && <ErrorBox error={m.action.error ?? m.remove.error} />}
      {edit && (
        <Modal title={edit.id ? 'Formani tahrirlash' : 'Yangi forma'} onClose={() => setEdit(null)}>
          <form onSubmit={submit} className="space-y-4">
            <Input  placeholder="Nomi (masalan: Bosh sahifa formasi)" value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required />
            <SourceSelect value={edit.source} onChange={(v) => setEdit({ ...edit, source: v })} />
            <TagPicker value={edit.tags ?? []} onChange={(v) => setEdit({ ...edit, tags: v })} />
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={edit.is_active ?? true} onCheckedChange={(v) => setEdit({ ...edit, is_active: v === true })} /> Faol
            </label>
            {(m.create.error ?? m.update.error) && <ErrorBox error={m.create.error ?? m.update.error} />}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setEdit(null)}>Bekor</Button>
              <Button >Saqlash</Button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}

function MetaPages() {
  const confirm = useConfirm()
  const list = useConfigList<MetaPage>('/integrations/meta/pages/')
  const m = useConfigMutations<MetaPage>('/integrations/meta/pages/')
  const [edit, setEdit] = useState<(Partial<MetaPage> & { access_token?: string }) | null>(null)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!edit) return
    const body: Record<string, unknown> = { page_id: edit.page_id, name: edit.name, source: edit.source ?? null, is_active: edit.is_active ?? true }
    if (edit.access_token) body.access_token = edit.access_token
    if (edit.id) m.update.mutate({ id: edit.id, body }, { onSuccess: () => setEdit(null) })
    else m.create.mutate(body, { onSuccess: () => setEdit(null) })
  }

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold">Meta (Facebook / Instagram) sahifalari</h3>
          <p className="text-xs text-muted">Lead Ads formalaridan lidlar webhook orqali keladi.</p>
        </div>
        <Button  onClick={() => setEdit({ is_active: true })}><Plus size={16} /> Sahifa</Button>
      </div>
      <Card className="divide-y divide-line">
        {list.data?.map((p) => (
          <div key={p.id} className={`flex items-center gap-2 px-4 py-2 text-sm ${p.is_active === false ? 'opacity-50' : ''}`}>
            <div className="min-w-0 flex-1">
              <div className="font-medium">{p.name}</div>
              <div className="text-xs text-muted">ID {p.page_id} · token {p.has_token ? 'bor' : <span className="text-danger-text">yo'q</span>}</div>
            </div>
            <Button variant="ghost" className="p-2" onClick={() => setEdit(p)} aria-label="Tahrirlash"><Pencil size={14} /></Button>
            <Button variant="ghost" className="p-2 text-danger-text" onClick={async () => (await confirm({ title: "Sahifa o'chirilsinmi?", message: "Shu Facebook sahifasidan lidlar kelmay qoladi.", confirmLabel: "O'chirish", danger: true })) && m.remove.mutate(p.id)} aria-label="O'chirish"><Trash2 size={14} /></Button>
          </div>
        ))}
        {list.data && !list.data.length && <Empty>Ulangan sahifa yo'q</Empty>}
      </Card>
      {edit && (
        <Modal title={edit.id ? 'Sahifani tahrirlash' : 'Meta sahifasini ulash'} onClose={() => setEdit(null)}>
          <form onSubmit={submit} className="space-y-4">
            <Input  placeholder="Nomi" value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required />
            <Input className="font-mono" placeholder="Page ID" value={edit.page_id ?? ''} onChange={(e) => setEdit({ ...edit, page_id: e.target.value })} required />
            <Input
              className="font-mono"
              type="password"
              autoComplete="off"
              placeholder={edit.id ? "Page access token (o'zgartirmaslik uchun bo'sh)" : 'Page access token'}
              value={edit.access_token ?? ''}
              onChange={(e) => setEdit({ ...edit, access_token: e.target.value })}
              required={!edit.id}
            />
            <SourceSelect value={edit.source} onChange={(v) => setEdit({ ...edit, source: v })} />
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={edit.is_active ?? true} onCheckedChange={(v) => setEdit({ ...edit, is_active: v === true })} /> Faol
            </label>
            {(m.create.error ?? m.update.error) && <ErrorBox error={m.create.error ?? m.update.error} />}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setEdit(null)}>Bekor</Button>
              <Button >Saqlash</Button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}

const META_STATUS: Record<string, string> = { pending: 'Kutilmoqda', done: 'Lid yaratildi', failed: 'Xato', skipped: "O'tkazib yuborildi" }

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
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Meta'dan kelgan lidlar jurnali</h3>
        <SelectField className="w-auto py-2" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Holat">
          <option value="">Hammasi</option>
          {Object.entries(META_STATUS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </SelectField>
      </div>
      <Card className="divide-y divide-line">
        {q.data?.results.map((l) => (
          <div key={l.id} className="flex items-center gap-2 px-4 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <div className="font-mono text-xs">{l.leadgen_id}</div>
              <div className={`text-xs ${l.status === 'failed' ? 'text-danger-text' : 'text-muted'}`}>
                {META_STATUS[l.status ?? ''] ?? l.status} · {dateTime(l.created_at)} {l.attempts ? `· ${l.attempts} urinish` : ''}
                {l.error && ` · ${l.error}`}
              </div>
            </div>
            {l.lead && <Link to={`/leads/${l.lead}`} className="text-xs text-primary-text hover:underline">Lid #{l.lead}</Link>}
            {l.status === 'failed' && (
              <Button variant="outline" className="px-2 py-1 text-xs" disabled={retry.isPending} onClick={() => retry.mutate(l.id)}>Qayta urinish</Button>
            )}
          </div>
        ))}
        {q.data && !q.data.results.length && <Empty>Yozuv yo'q</Empty>}
      </Card>
      {retry.isError && <ErrorBox error={retry.error} />}
    </section>
  )
}

export function IntegrationsTab() {
  return (
    <div className="space-y-6">
      <Forms />
      <MetaPages />
      <MetaLeads />
    </div>
  )
}
