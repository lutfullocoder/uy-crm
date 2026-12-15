import { Checkbox } from '@/components/ui/checkbox'
import { Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useConfigList, useConfigMutations } from '../../api/config'
import type { CustomField } from '../../api/types'
import { Empty, ErrorBox, Modal, Skeleton } from '../../components/ui'
import { useConfirm } from '../../components/confirmContext'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { SelectField } from '@/components/ui/select-field'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

const TYPES: Record<string, string> = {
  text: 'Matn',
  number: 'Son',
  date: 'Sana',
  select: "Ro'yxat",
  multiselect: "Ro'yxat (bir nechta)",
  checkbox: 'Belgi (ha/yo‘q)',
  long_text: 'Uzun matn',
  money: 'Summa',
  phone: 'Telefon',
  url: 'Havola',
  user: 'Xodim',
  formula: 'Formula (hisoblanadi)',
}
const SECTIONS: Record<string, string> = { operator: 'Operator', office: 'Ofis' }
type Access = 'edit' | 'view' | 'hidden'
const ACCESS: Record<Access, string> = { edit: 'Tahrirlaydi', view: "Faqat ko'radi", hidden: 'Yashirin' }
const ROLES = [['operator', 'Operator'], ['office_manager', 'Ofis menejeri']] as const
/** Backend DEFAULT_ACCESS bilan bir xil: bo'lim bo'yicha sukut. */
const DEFAULT_ACCESS: Record<string, Record<string, Access>> = {
  operator: { operator: 'edit', office_manager: 'edit' },
  office: { operator: 'hidden', office_manager: 'edit' },
}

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
    formula: field?.formula ?? '',
    access: { ...((field?.access ?? {}) as Record<string, Access>) },
  })
  const save = field ? m.update : m.create
  const isList = f.field_type === 'select' || f.field_type === 'multiselect'
  const isFormula = f.field_type === 'formula'
  const accessOf = (role: string): Access => {
    const a = f.access[role] ?? DEFAULT_ACCESS[f.section]?.[role] ?? 'hidden'
    return isFormula && a === 'edit' ? 'view' : a
  }
  const operatorCanEdit = accessOf('operator') === 'edit' && !isFormula

  function submit(e: FormEvent) {
    e.preventDefault()
    const access = Object.fromEntries(ROLES.map(([r]) => [r, accessOf(r)]))
    const body = {
      ...f,
      access,
      formula: isFormula ? f.formula : '',
      is_required: operatorCanEdit && f.is_required,
      options: isList ? f.options.split('\n').map((s) => s.trim()).filter(Boolean) : [],
    }
    if (field) m.update.mutate({ id: field.id, body }, { onSuccess: onClose })
    else m.create.mutate(body, { onSuccess: onClose })
  }

  return (
    <Modal title={field ? 'Maydonni tahrirlash' : 'Yangi maydon'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Input  placeholder="Nomi (masalan: Budjet)" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        <Input className="font-mono" placeholder="Kod (lotincha, masalan: budget)" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} required disabled={!!field} />
        <div className="grid grid-cols-2 gap-2">
          <SelectField  value={f.field_type} onChange={(e) => setF({ ...f, field_type: e.target.value as typeof f.field_type })} disabled={!!field} aria-label="Turi">
            {Object.entries(TYPES).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </SelectField>
          <SelectField  value={f.section} onChange={(e) => setF({ ...f, section: e.target.value as typeof f.section, access: {} })} aria-label="Bo'lim">
            {Object.entries(SECTIONS).map(([k, v]) => (
              <option key={k} value={k}>{v} bo'limi</option>
            ))}
          </SelectField>
        </div>
        <Input  placeholder="Guruh (ixtiyoriy)" value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })} />
        {isList && (
          <Textarea className="min-h-24" placeholder={'Variantlar — har biri yangi qatorda'} value={f.options} onChange={(e) => setF({ ...f, options: e.target.value })} />
        )}
        {isFormula && (
          <div>
            <Input className="font-mono" placeholder="Masalan: budget_usd - paid_usd" value={f.formula} onChange={(e) => setF({ ...f, formula: e.target.value })} required aria-label="Formula" />
            <p className="mt-1 text-xs text-muted">Son yoki summa turidagi maydon kodlari, raqamlar va + − × ÷ ( ). Qo'lda o'zgartirilmaydi, saqlanganda o'zi hisoblanadi.</p>
          </div>
        )}
        <fieldset className="space-y-2">
          <Label asChild><legend className="mb-1.5">Kim nima qila oladi (ROP — hammasini)</legend></Label>
          {ROLES.map(([role, label]) => (
            <div key={role} className="flex items-center justify-between gap-2 text-sm">
              <span>{label}</span>
              <SelectField className="w-44" value={accessOf(role)} aria-label={`${label} uchun ruxsat`}
                onChange={(e) => setF({ ...f, access: { ...f.access, [role]: e.target.value as Access } })}>
                {(Object.keys(ACCESS) as Access[]).filter((a) => !(isFormula && a === 'edit')).map((a) => (
                  <option key={a} value={a}>{ACCESS[a]}</option>
                ))}
              </SelectField>
            </div>
          ))}
        </fieldset>
        <label className={`flex items-center gap-2 text-sm ${operatorCanEdit ? '' : 'text-muted'}`}>
          <Checkbox checked={operatorCanEdit && f.is_required} disabled={!operatorCanEdit} onCheckedChange={(v) => setF({ ...f, is_required: v === true })} />{' '}
          Har doim majburiy (har qanday etapga o'tishda)
        </label>
        {!operatorCanEdit && (
          <p className="text-xs text-muted">
            Operator to'ldira olmaydigan maydon har doim majburiy bo'la olmaydi. Kerak bo'lsa, Etaplar bo'limida kerakli
            etapga majburiy qiling.
          </p>
        )}
        {save.isError && <ErrorBox error={save.error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Bekor</Button>
          <Button  disabled={save.isPending}>Saqlash</Button>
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
        <Button  onClick={() => setEdit('new')}><Plus size={16} /> Maydon</Button>
      </div>
      {(m.remove.error ?? m.update.error) && <ErrorBox error={m.remove.error ?? m.update.error} />}
      {list.isPending ? (
        <Skeleton lines={5} />
      ) : (
        <Card className="divide-y divide-line">
          {list.data?.map((f) => (
            <div key={f.id} className={`flex items-center gap-2 px-4 py-2 text-sm ${f.is_active === false ? 'opacity-50' : ''}`}>
              <div className="min-w-0 flex-1">
                <div className="font-medium">{f.name} {f.is_required && <span className="text-danger-text">*</span>}</div>
                <div className="text-xs text-muted">
                  <code>{f.code}</code> · {TYPES[f.field_type]} · {SECTIONS[f.section ?? 'operator']}{f.group ? ` · ${f.group}` : ''}
                </div>
              </div>
              {f.is_active === false ? (
                <Button variant="ghost" className="p-2" onClick={() => m.update.mutate({ id: f.id, body: { is_active: true } })} aria-label="Tiklash"><RotateCcw size={14} /></Button>
              ) : (
                <>
                  <Button variant="ghost" className="p-2" onClick={() => setEdit(f)} aria-label="Tahrirlash"><Pencil size={14} /></Button>
                  <Button variant="ghost" className="p-2 text-danger-text" onClick={async () => (await confirm({ title: `«${f.name}» o'chirilsinmi?`, message: "Maydon yashiriladi, to'ldirilgan qiymatlar bazada qoladi.", confirmLabel: "O'chirish", danger: true })) && m.remove.mutate(f.id)} aria-label="O'chirish"><Trash2 size={14} /></Button>
                </>
              )}
            </div>
          ))}
          {list.data && !list.data.length && <Empty>Maydonlar yo'q</Empty>}
        </Card>
      )}
      <label className="flex items-center gap-2 text-xs text-muted">
        <Checkbox checked={showInactive} onCheckedChange={(v) => setShowInactive(v === true)} /> O'chirilganlarni ham ko'rsatish
      </label>
      {edit && <FieldForm field={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </div>
  )
}
