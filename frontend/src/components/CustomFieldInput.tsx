import { useUsers } from '../api/queries'
import type { CustomField } from '../api/types'
import { fieldOptions, type FieldValue } from '../lib/customFields'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/ui/select-field'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

/** Kartadagi qator ichida: tinch holatda oddiy matn kabi, ustiga kelganda yoki fokusda maydon ko'rinadi.
 *  Telefonda hover yo'q — yengil ramka doim turadi. */
const INLINE = 'h-8 border-transparent bg-transparent px-2 shadow-none max-md:border-line-soft hover:border-line hover:bg-panel-2/50 focus-visible:border-ring focus-visible:bg-panel-2 data-[state=open]:border-ring data-[state=open]:bg-panel-2 dark:bg-transparent'

function UserSelect({ value, onChange, aria, cls, placeholder }: {
  value: FieldValue
  onChange: (v: FieldValue) => void
  aria: { id: string; 'aria-invalid'?: boolean }
  cls: string
  placeholder: string
}) {
  const users = useUsers(true)
  return (
    <SelectField {...aria} className={cls} value={value == null ? '' : String(value)} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}>
      <option value="">Tanlanmagan</option>
      {users.data?.results.map((u) => (
        <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
      ))}
    </SelectField>
  )
}

/** Qo'shimcha maydon turiga qarab kiritish elementi (matn, son, summa, sana, ro'yxat, belgi, telefon, havola, xodim). */
export function CustomFieldInput({ field, value, onChange, id, invalid, inline = false }: {
  field: CustomField
  value: FieldValue
  onChange: (v: FieldValue) => void
  id: string
  invalid?: boolean
  inline?: boolean
}) {
  const aria = { id, 'aria-invalid': invalid || undefined }
  const cls = cn(inline && INLINE, invalid && 'border-danger')
  const empty = inline ? '—' : undefined
  const choose = inline ? '—' : 'Tanlang…'
  switch (field.field_type) {
    case 'long_text':
      return <Textarea {...aria} className={cn(cls, inline ? 'h-auto min-h-8 py-1.5' : 'min-h-24')} placeholder={empty} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
    case 'phone':
      return <Input {...aria} type="tel" className={cls} placeholder={inline ? '—' : '+998 90 123 45 67'} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
    case 'url':
      return <Input {...aria} type="url" className={cls} placeholder={inline ? '—' : 'https://'} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
    case 'user':
      return <UserSelect value={value} onChange={onChange} aria={aria} cls={cls} placeholder={choose} />
    case 'number':
    case 'money':
      return <Input {...aria} className={cls} inputMode="decimal" placeholder={empty} value={value == null ? '' : String(value)} onChange={(e) => onChange(e.target.value)} />
    case 'date':
      return <Input {...aria} type="date" className={cls} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
    case 'select':
      return (
        <SelectField {...aria} className={cls} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={choose}>
          <option value="">Tanlanmagan</option>
          {fieldOptions(field).map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </SelectField>
      )
    case 'multiselect': {
      const selected = Array.isArray(value) ? value : []
      return (
        <div {...aria} role="group" className="flex flex-wrap gap-2">
          {fieldOptions(field).map((o) => {
            const on = selected.includes(o)
            return (
              <button
                key={o}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? selected.filter((x) => x !== o) : [...selected, o])}
                className={cn('rounded-md transition-colors', inline ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-sm', on ? 'bg-accent-subtle font-medium text-primary-text ring-1 ring-primary/40 ring-inset' : 'bg-panel-2 text-muted hover:text-text')}
              >
                {o}
              </button>
            )
          })}
        </div>
      )
    }
    case 'checkbox':
      return (
        <div {...aria} role="group" className="flex gap-2">
          {([[true, 'Ha'], [false, "Yo'q"]] as const).map(([v, l]) => (
            <Button
              key={l}
              type="button"
              aria-pressed={value === v}
              onClick={() => onChange(value === v ? null : v)}
              variant={value === v ? 'selected' : 'outline'} size={inline ? 'sm' : 'default'} className="flex-1"
            >
              {l}
            </Button>
          ))}
        </div>
      )
    default:
      return <Input {...aria} className={cls} placeholder={empty} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
  }
}
