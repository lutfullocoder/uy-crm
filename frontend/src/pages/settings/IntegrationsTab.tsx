import { Copy, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/client'
import { useConfigList, useConfigMutations } from '../../api/config'
import { useSources } from '../../api/queries'
import type { LeadForm, MetaLead, MetaPage, Paginated } from '../../api/types'
import { Empty, ErrorBox, Modal } from '../../components/ui'
import { dateTime } from '../../lib/format'
import { useConfirm } from '../../components/confirmContext'

function SourceSelect({ value, onChange }: { value: number | null | undefined; onChange: (v: number | null) => void }) {
  const sources = useSources()
  return (
    <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} aria-label="Manba">
      <option value="">Manba tanlanmagan</option>
      {sources.data?.map((s) => (
        <option key={s.id} value={s.id}>{s.name}</option>
      ))}
    </select>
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
    const body = { name: edit.name, source: edit.source ?? null, is_active: edit.is_active ?? true }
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
        <button className="btn-primary" onClick={() => setEdit({ is_active: true })}><Plus size={16} /> Forma</button>
      </div>
      <div className="card divide-y divide-line">
        {list.data?.map((f) => (
          <div key={f.id} className={`px-4 py-2 text-sm ${f.is_active === false ? 'opacity-50' : ''}`}>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{f.name}</div>
                <div className="text-xs text-muted">
                  {f.submissions} ta yuborilgan · oxirgisi {dateTime(f.last_submission_at)}
                </div>
              </div>
              <button className="btn-ghost p-2" onClick={() => setEdit(f)} aria-label="Tahrirlash"><Pencil size={14} /></button>
              <button className="btn-ghost p-2" title="Tokenni yangilash (eski manzil ishlamay qoladi)" aria-label="Tokenni yangilash" onClick={async () => (await confirm({ title: 'Token yangilansinmi?', message: "Eski manzil darhol ishlamay qoladi — saytdagi formani yangi manzilga ulash kerak.", confirmLabel: 'Yangilash', danger: true })) && m.action.mutate({ id: f.id, action: 'regenerate-token' })}><RefreshCw size={14} /></button>
              <button className="btn-ghost p-2 text-danger-text" onClick={async () => (await confirm({ title: "Forma o'chirilsinmi?", message: "Shu formadan lidlar kelmay qoladi.", confirmLabel: "O'chirish", danger: true })) && m.remove.mutate(f.id)} aria-label="O'chirish"><Trash2 size={14} /></button>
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
      </div>
      {(m.action.error ?? m.remove.error) && <ErrorBox error={m.action.error ?? m.remove.error} />}
      {edit && (
        <Modal title={edit.id ? 'Formani tahrirlash' : 'Yangi forma'} onClose={() => setEdit(null)}>
          <form onSubmit={submit} className="space-y-4">
            <input className="input" placeholder="Nomi (masalan: Bosh sahifa formasi)" value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required />
            <SourceSelect value={edit.source} onChange={(v) => setEdit({ ...edit, source: v })} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={edit.is_active ?? true} onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })} /> Faol
            </label>
            {(m.create.error ?? m.update.error) && <ErrorBox error={m.create.error ?? m.update.error} />}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Bekor</button>
              <button className="btn-primary">Saqlash</button>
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
        <button className="btn-primary" onClick={() => setEdit({ is_active: true })}><Plus size={16} /> Sahifa</button>
      </div>
      <div className="card divide-y divide-line">
        {list.data?.map((p) => (
          <div key={p.id} className={`flex items-center gap-2 px-4 py-2 text-sm ${p.is_active === false ? 'opacity-50' : ''}`}>
            <div className="min-w-0 flex-1">
              <div className="font-medium">{p.name}</div>
              <div className="text-xs text-muted">ID {p.page_id} · token {p.has_token ? 'bor' : <span className="text-danger-text">yo'q</span>}</div>
            </div>
            <button className="btn-ghost p-2" onClick={() => setEdit(p)} aria-label="Tahrirlash"><Pencil size={14} /></button>
            <button className="btn-ghost p-2 text-danger-text" onClick={async () => (await confirm({ title: "Sahifa o'chirilsinmi?", message: "Shu Facebook sahifasidan lidlar kelmay qoladi.", confirmLabel: "O'chirish", danger: true })) && m.remove.mutate(p.id)} aria-label="O'chirish"><Trash2 size={14} /></button>
          </div>
        ))}
        {list.data && !list.data.length && <Empty>Ulangan sahifa yo'q</Empty>}
      </div>
      {edit && (
        <Modal title={edit.id ? 'Sahifani tahrirlash' : 'Meta sahifasini ulash'} onClose={() => setEdit(null)}>
          <form onSubmit={submit} className="space-y-4">
            <input className="input" placeholder="Nomi" value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required />
            <input className="input font-mono" placeholder="Page ID" value={edit.page_id ?? ''} onChange={(e) => setEdit({ ...edit, page_id: e.target.value })} required />
            <input
              className="input font-mono"
              type="password"
              autoComplete="off"
              placeholder={edit.id ? "Page access token (o'zgartirmaslik uchun bo'sh)" : 'Page access token'}
              value={edit.access_token ?? ''}
              onChange={(e) => setEdit({ ...edit, access_token: e.target.value })}
              required={!edit.id}
            />
            <SourceSelect value={edit.source} onChange={(v) => setEdit({ ...edit, source: v })} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={edit.is_active ?? true} onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })} /> Faol
            </label>
            {(m.create.error ?? m.update.error) && <ErrorBox error={m.create.error ?? m.update.error} />}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Bekor</button>
              <button className="btn-primary">Saqlash</button>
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
        <select className="input w-auto py-2" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Holat">
          <option value="">Hammasi</option>
          {Object.entries(META_STATUS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>
      <div className="card divide-y divide-line">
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
              <button className="btn-outline px-2 py-1 text-xs" disabled={retry.isPending} onClick={() => retry.mutate(l.id)}>Qayta urinish</button>
            )}
          </div>
        ))}
        {q.data && !q.data.results.length && <Empty>Yozuv yo'q</Empty>}
      </div>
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
