import { Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useConfigList, useConfigMutations } from '../../api/config'
import type { CustomField } from '../../api/types'
import { Empty, ErrorBox, Modal, Skeleton } from '../../components/ui'
import { useConfirm } from '../../components/confirmContext'

const TYPES: Record<string, string> = {
  text: 'Matn',
  number: 'Son',
  date: 'Sana',
  select: "Ro'yxat",
  multiselect: "Ro'yxat (bir nechta)",
  checkbox: 'Belgi (ha/yo‘q)',
}
const SECTIONS: Record<string, string> = { operator: 'Operator', office: 'Ofis' }

function FieldForm({ field, onClose }: { field?: CustomField; onClose: () => void }) {
  const m = useConfigMutations<CustomField>('/config/fields/')
  const [f, setF] = useState({
    name: field?.name ?? '',
    code: field?.code ?? '',
    field_type: field?.field_type ?? 'text',
    section: field?.section ?? 'operator',
    group: field?.group ?? '',
    options: Array.isArray(field?.options) ? (field.options as string[]).join('\n') : '',
    is_required: field?.is_required ?? false,
  })
  const save = field ? m.update : m.create
  const isList = f.field_type === 'select' || f.field_type === 'multiselect'

  function submit(e: FormEvent) {
    e.preventDefault()
    const body = { ...f, options: isList ? f.options.split('\n').map((s) => s.trim()).filter(Boolean) : [] }
    if (field) m.update.mutate({ id: field.id, body }, { onSuccess: onClose })
    else m.create.mutate(body, { onSuccess: onClose })
  }

  return (
    <Modal title={field ? 'Maydonni tahrirlash' : 'Yangi maydon'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <input className="input" placeholder="Nomi (masalan: Budjet)" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        <input className="input font-mono" placeholder="Kod (lotincha, masalan: budget)" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} required disabled={!!field} />
        <div className="grid grid-cols-2 gap-2">
          <select className="input" value={f.field_type} onChange={(e) => setF({ ...f, field_type: e.target.value as typeof f.field_type })} disabled={!!field} aria-label="Turi">
            {Object.entries(TYPES).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <select className="input" value={f.section} onChange={(e) => setF({ ...f, section: e.target.value as typeof f.section, is_required: e.target.value === 'office' ? false : f.is_required })} aria-label="Bo'lim">
            {Object.entries(SECTIONS).map(([k, v]) => (
              <option key={k} value={k}>{v} bo'limi</option>
            ))}
          </select>
        </div>
        <input className="input" placeholder="Guruh (ixtiyoriy)" value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })} />
        {isList && (
          <textarea className="input min-h-24" placeholder={'Variantlar — har biri yangi qatorda'} value={f.options} onChange={(e) => setF({ ...f, options: e.target.value })} />
        )}
        <label className={`flex items-center gap-2 text-sm ${f.section === 'office' ? 'text-muted' : ''}`}>
          <input type="checkbox" checked={f.is_required} disabled={f.section === 'office'} onChange={(e) => setF({ ...f, is_required: e.target.checked })} />{' '}
          Har doim majburiy (har qanday etapga o'tishda)
        </label>
        {f.section === 'office' && (
          <p className="text-xs text-muted">
            Ofis maydoni har doim majburiy bo'la olmaydi — operator uni ko'rmaydi. Kerak bo'lsa, Etaplar bo'limida ofis menejeri
            ishlaydigan etapga majburiy qiling.
          </p>
        )}
        {save.isError && <ErrorBox error={save.error} />}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Bekor</button>
          <button className="btn-primary" disabled={save.isPending}>Saqlash</button>
        </div>
      </form>
    </Modal>
  )
}

export function FieldsTab() {
  const confirm = useConfirm()
  const [showInactive, setShowInactive] = useState(false)
  const list = useConfigList<CustomField>('/config/fields/', { include_inactive: showInactive ? 1 : undefined })
  const m = useConfigMutations<CustomField>('/config/fields/')
  const [edit, setEdit] = useState<CustomField | 'new' | null>(null)
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">Lid kartasidagi qo'shimcha maydonlar.</p>
        <button className="btn-primary" onClick={() => setEdit('new')}><Plus size={16} /> Maydon</button>
      </div>
      {(m.remove.error ?? m.update.error) && <ErrorBox error={m.remove.error ?? m.update.error} />}
      {list.isPending ? (
        <Skeleton lines={5} />
      ) : (
        <div className="card divide-y divide-line">
          {list.data?.map((f) => (
            <div key={f.id} className={`flex items-center gap-2 px-4 py-2 text-sm ${f.is_active === false ? 'opacity-50' : ''}`}>
              <div className="min-w-0 flex-1">
                <div className="font-medium">{f.name} {f.is_required && <span className="text-danger-text">*</span>}</div>
                <div className="text-xs text-muted">
                  <code>{f.code}</code> · {TYPES[f.field_type]} · {SECTIONS[f.section ?? 'operator']}{f.group ? ` · ${f.group}` : ''}
                </div>
              </div>
              {f.is_active === false ? (
                <button className="btn-ghost p-2" onClick={() => m.update.mutate({ id: f.id, body: { is_active: true } })} aria-label="Tiklash"><RotateCcw size={14} /></button>
              ) : (
                <>
                  <button className="btn-ghost p-2" onClick={() => setEdit(f)} aria-label="Tahrirlash"><Pencil size={14} /></button>
                  <button className="btn-ghost p-2 text-danger-text" onClick={async () => (await confirm({ title: `«${f.name}» o'chirilsinmi?`, message: "Maydon yashiriladi, to'ldirilgan qiymatlar bazada qoladi.", confirmLabel: "O'chirish", danger: true })) && m.remove.mutate(f.id)} aria-label="O'chirish"><Trash2 size={14} /></button>
                </>
              )}
            </div>
          ))}
          {list.data && !list.data.length && <Empty>Maydonlar yo'q</Empty>}
        </div>
      )}
      <label className="flex items-center gap-2 text-xs text-muted">
        <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> O'chirilganlarni ham ko'rsatish
      </label>
      {edit && <FieldForm field={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </div>
  )
}
