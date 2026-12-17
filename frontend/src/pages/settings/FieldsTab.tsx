import { AlignLeft, Banknote, Calendar, Hash, Link2, List, ListChecks, Pencil, Phone, Plus, RotateCcw, Sigma, ToggleLeft, Trash2, Type, User, type LucideIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useConfigList, useConfigMutations } from '../../api/config'
import { usePipelines } from '../../api/queries'
import type { CustomField } from '../../api/types'
import { Empty, ErrorBox, Skeleton } from '../../components/ui'
import { useConfirm } from '../../components/confirmContext'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { SelectField } from '@/components/ui/select-field'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { SegmentedControl } from '@/components/ui/segmented'
import { Switch } from '@/components/ui/switch'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { Chip, FormSection } from './common'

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
const TYPE_ICON: Record<string, LucideIcon> = {
  text: Type, number: Hash, date: Calendar, select: List, multiselect: ListChecks, checkbox: ToggleLeft,
  long_text: AlignLeft, money: Banknote, phone: Phone, url: Link2, user: User, formula: Sigma,
}
const SECTIONS: Record<string, string> = { operator: 'Operator', office: 'Ofis' }
const SECTION_HINT: Record<string, string> = {
  operator: "Lid kartasida hamma ko'radi va to'ldiradi",
  office: "Ofis menejeri to'ldiradi, operatorga sukut bo'yicha yashirin",
}
type Access = 'edit' | 'view' | 'hidden'
const ACCESS: Record<Access, string> = { edit: 'Tahrirlaydi', view: "Ko'radi", hidden: 'Yashirin' }
const ROLES = [['operator', 'Operator'], ['office_manager', 'Ofis menejeri']] as const
/** Backend DEFAULT_ACCESS bilan bir xil: bo'lim bo'yicha sukut. */
const DEFAULT_ACCESS: Record<string, Record<string, Access>> = {
  operator: { operator: 'edit', office_manager: 'edit' },
  office: { operator: 'hidden', office_manager: 'edit' },
}

function FieldForm({ field, onClose }: { field?: CustomField; onClose: () => void }) {
  const m = useConfigMutations<CustomField>('/config/fields/')
  const pipelines = (usePipelines().data ?? []).filter((p) => p.is_active)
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
    pipelines: field?.pipelines ?? [],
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
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <SheetHeader>
            <SheetTitle>{field ? 'Maydonni tahrirlash' : 'Yangi maydon'}</SheetTitle>
            <SheetDescription>Lid kartasidagi qo'shimcha maydon</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <FormSection title="Nomi va kodi" htmlFor="fd-name" hint={field ? "Kod saqlangandan keyin o'zgarmaydi" : 'Kod — lotin harflarida, formula va importda ishlatiladi'}>
              <Input id="fd-name" placeholder="Nomi, masalan: Budjet" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required autoFocus />
              <Input aria-label="Kod" className="font-mono" placeholder="kod, masalan: budget" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} required disabled={!!field} />
            </FormSection>

            <FormSection title="Turi" htmlFor="fd-type" hint={field ? "Tur saqlangandan keyin o'zgarmaydi" : undefined}>
              <SelectField id="fd-type" value={f.field_type} onChange={(e) => setF({ ...f, field_type: e.target.value as typeof f.field_type })} disabled={!!field}>
                {Object.entries(TYPES).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </SelectField>
              {isList && (
                <>
                <p className="pt-1 text-xs text-muted">Variantlar — har biri yangi qatorda</p>
                <Textarea aria-label="Variantlar" className="min-h-28" placeholder={'Variantlar — har biri yangi qatorda'} value={f.options} onChange={(e) => setF({ ...f, options: e.target.value })} />
                </>
              )}
              {isFormula && (
                <div className="space-y-1.5">
                  <Input className="font-mono" placeholder="budget_usd - paid_usd" value={f.formula} onChange={(e) => setF({ ...f, formula: e.target.value })} required aria-label="Formula" />
                  <p className="text-xs text-muted">Son yoki summa turidagi maydon kodlari, raqamlar va + − × ÷ ( ). Qo'lda o'zgartirilmaydi, saqlanganda o'zi hisoblanadi.</p>
                </div>
              )}
            </FormSection>

            <FormSection title="Bo'lim" hint={SECTION_HINT[f.section]}>
              <SegmentedControl
                label="Bo'lim"
                value={f.section}
                onChange={(v) => setF({ ...f, section: v as typeof f.section, access: {} })}
                items={Object.entries(SECTIONS).map(([k, v]) => ({ value: k, label: v }))}
              />
              <Input aria-label="Guruh" placeholder="Guruh (ixtiyoriy), masalan: Qiziqish" value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })} />
            </FormSection>

            {(pipelines.length > 1 || f.pipelines.length > 0) && (
              <FormSection
                title="Voronkalar"
                hint={f.pipelines.length ? "Maydon faqat tanlangan voronkalar lidlarida ko'rinadi" : "Hech biri tanlanmagan — maydon hamma voronkada ko'rinadi"}
              >
                <div className="flex flex-wrap gap-2">
                  {pipelines.map((p) => (
                    <Chip
                      key={p.id}
                      on={f.pipelines.includes(p.id)}
                      onClick={() => setF({ ...f, pipelines: f.pipelines.includes(p.id) ? f.pipelines.filter((x) => x !== p.id) : [...f.pipelines, p.id] })}
                    >
                      {p.name}
                    </Chip>
                  ))}
                </div>
              </FormSection>
            )}

            <FormSection title="Ruxsatlar" hint="ROP hamma maydonni ko'radi va tahrirlaydi">
              <div className="space-y-2">
                {ROLES.map(([role, label]) => (
                  <div key={role} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-muted">{label}</span>
                    <SegmentedControl
                      label={`${label} uchun ruxsat`}
                      value={accessOf(role)}
                      onChange={(v) => setF({ ...f, access: { ...f.access, [role]: v as Access } })}
                      items={(Object.keys(ACCESS) as Access[]).filter((a) => !(isFormula && a === 'edit')).map((a) => ({ value: a, label: ACCESS[a] }))}
                    />
                  </div>
                ))}
              </div>
            </FormSection>

            <FormSection title="Majburiylik">
              <label className={cn('flex items-start justify-between gap-4 text-sm', !operatorCanEdit && 'text-muted')}>
                <span>
                  Har doim majburiy
                  <span className="block text-xs text-muted">
                    {operatorCanEdit
                      ? "Har qanday etapga o'tishda to'ldirilishi shart"
                      : "Operator to'ldira olmaydigan maydon har doim majburiy bo'la olmaydi — kerak bo'lsa, Voronka bo'limida etapga majburiy qiling."}
                  </span>
                </span>
                <Switch checked={operatorCanEdit && f.is_required} disabled={!operatorCanEdit} onCheckedChange={(v) => setF({ ...f, is_required: v })} aria-label="Har doim majburiy" />
              </label>
            </FormSection>
            {save.isError && <div className="px-5 pb-4"><ErrorBox error={save.error} /></div>}
          </div>
          <SheetFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Bekor</Button>
            <Button className="ml-auto" disabled={save.isPending || !f.name.trim() || !f.code.trim()}>{field ? 'Saqlash' : "Qo'shish"}</Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}

function FieldRow({ f, onEdit, onRemove, onRestore }: { f: CustomField; onEdit: () => void; onRemove: () => void; onRestore: () => void }) {
  const Icon = TYPE_ICON[f.field_type] ?? Type
  const off = f.is_active === false
  const access = (f.access ?? {}) as Record<string, Access>
  const opAccess = access.operator ?? DEFAULT_ACCESS[f.section ?? 'operator']?.operator
  const pipelines = usePipelines().data ?? []
  const linked = pipelines.filter((p) => f.pipelines?.includes(p.id)).map((p) => p.name)
  return (
    <li className={cn('group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-panel-2/40', off && 'opacity-60')}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-panel-2 text-muted" title={TYPES[f.field_type]} aria-hidden>
        <Icon size={15} strokeWidth={1.75} />
      </span>
      <button type="button" disabled={off} onClick={onEdit} className="min-w-0 flex-1 rounded-sm text-left focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none disabled:cursor-default">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-medium">{f.name}</span>
          {f.is_required && <Badge variant="warning">Majburiy</Badge>}
          {linked.length > 0 && <Badge variant="neutral" title={linked.join(', ')}>{linked.length === 1 ? linked[0] : `${linked.length} ta voronka`}</Badge>}
          {off && <Badge variant="neutral">O'chirilgan</Badge>}
          {opAccess === 'hidden' && f.section === 'operator' && <Badge variant="neutral">Operatorga yashirin</Badge>}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
          <span>{TYPES[f.field_type]}</span>
          <span aria-hidden>·</span>
          <code className="font-mono text-faint">{f.code}</code>
        </div>
      </button>
      <div className="flex shrink-0 items-center gap-0.5 transition-opacity duration-150 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
        {off ? (
          <Button variant="ghost" size="sm" onClick={onRestore}><RotateCcw size={14} /> Tiklash</Button>
        ) : (
          <>
            <Button variant="ghost" size="icon-sm" onClick={onEdit} aria-label="Tahrirlash" title="Tahrirlash"><Pencil size={14} /></Button>
            <Button variant="ghost" size="icon-sm" className="hover:bg-danger/12 hover:text-danger-text" onClick={onRemove} aria-label="O'chirish" title="O'chirish"><Trash2 size={14} /></Button>
          </>
        )}
      </div>
    </li>
  )
}

export function FieldsTab() {
  const confirm = useConfirm()
  const [showInactive, setShowInactive] = useState(false)
  const list = useConfigList<CustomField>('/config/fields/', { include_inactive: showInactive ? 1 : undefined })
  const m = useConfigMutations<CustomField>('/config/fields/')
  const [edit, setEdit] = useState<CustomField | 'new' | null>(null)
  const all = list.data ?? []
  const active = all.filter((f) => f.is_active !== false)

  // Bo'lim → guruh bo'yicha: lid kartasidagi joylashuv bilan bir xil.
  const sections = Object.keys(SECTIONS).map((sec) => {
    const items = all.filter((f) => (f.section ?? 'operator') === sec)
    const groups = [...new Set(items.map((f) => f.group || ''))]
    return { sec, items, groups }
  })

  const remove = async (f: CustomField) =>
    (await confirm({ title: `«${f.name}» o'chirilsinmi?`, message: "Maydon yashiriladi, to'ldirilgan qiymatlar bazada qoladi.", confirmLabel: "O'chirish", danger: true })) && m.remove.mutate(f.id)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-muted tabular-nums">
          {list.data ? `${active.length} ta maydon · ${active.filter((f) => f.is_required).length} tasi majburiy` : ' '}
        </div>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-muted">
            <Switch size="sm" checked={showInactive} onCheckedChange={setShowInactive} />
            O'chirilganlar
          </label>
          <Button size="sm" onClick={() => setEdit('new')}><Plus /> Maydon qo'shish</Button>
        </div>
      </div>
      {(m.remove.error ?? m.update.error) && <ErrorBox error={m.remove.error ?? m.update.error} />}
      {list.isPending ? (
        <Skeleton lines={5} />
      ) : !all.length ? (
        <Card><Empty icon={Type} hint="Lid kartasiga o'zingizga kerakli ma'lumotlarni qo'shing: budjet, xona soni va h.k.">Maydonlar yo'q</Empty></Card>
      ) : (
        sections.filter((x) => x.items.length).map(({ sec, items, groups }) => (
          <Card key={sec} className="overflow-hidden">
            <div className="flex items-baseline justify-between gap-2 border-b border-line px-4 py-3">
              <div>
                <h3 className="text-sm font-medium">{SECTIONS[sec]} bo'limi</h3>
                <p className="text-xs text-muted">{SECTION_HINT[sec]}</p>
              </div>
              <span className="text-xs text-muted tabular-nums">{items.length}</span>
            </div>
            {groups.map((g) => (
              <div key={g || '_'}>
                {(groups.length > 1 || g) && (
                  <div className="bg-panel-2/40 px-4 py-1.5 text-xs font-medium text-muted">{g || 'Guruhsiz'}</div>
                )}
                <ul className="divide-y divide-line-soft">
                  {items.filter((f) => (f.group || '') === g).map((f) => (
                    <FieldRow key={f.id} f={f} onEdit={() => setEdit(f)} onRemove={() => remove(f)} onRestore={() => m.update.mutate({ id: f.id, body: { is_active: true } })} />
                  ))}
                </ul>
              </div>
            ))}
          </Card>
        ))
      )}
      {edit && <FieldForm field={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </div>
  )
}
