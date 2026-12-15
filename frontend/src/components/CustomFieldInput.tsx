import { useUsers } from '../api/queries'
import type { CustomField } from '../api/types'
import { fieldOptions, type FieldValue } from '../lib/customFields'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** shadcn Input bilan bir xil ko'rinish. */
const BOXED = 'h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-sm text-text shadow-xs outline-none placeholder:text-faint focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35 aria-invalid:border-danger dark:bg-line/30 max-md:text-base'
/** Kartadagi qator ichida: ixcham, lekin bo'sh bo'lsa ham maydon ekani ko'rinadi (chegara va och fon). */
const INLINE = 'h-8 w-full min-w-0 rounded-md border border-line bg-panel-2/50 px-2 text-sm text-text outline-none placeholder:text-faint hover:border-input focus-visible:border-ring focus-visible:bg-panel-2 focus-visible:ring-[3px] focus-visible:ring-ring/35 aria-invalid:border-danger max-md:text-base'

function UserSelect({ value, onChange, aria, cls }: {
  value: FieldValue
  onChange: (v: FieldValue) => void
  aria: Record<string, unknown>
  cls: string
}) {
  const users = useUsers(true)
  return (
    <select {...aria} className={cls} value={value == null ? '' : String(value)} onChange={(e) => onChange(e.target.value)}>
      <option value="">Tanlang…</option>
      {users.data?.results.map((u) => (
        <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
      ))}
    </select>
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
  const cls = cn(inline ? INLINE : BOXED, invalid && 'border-danger')
  switch (field.field_type) {
    case 'long_text':
      return <textarea {...aria} className={cn(cls, inline ? 'h-auto min-h-16 py-1' : 'h-auto min-h-24')} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
    case 'phone':
      return <input {...aria} type="tel" className={cls} placeholder="+998 90 123 45 67" value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
    case 'url':
      return <input {...aria} type="url" className={cls} placeholder="https://" value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
    case 'user':
      return <UserSelect value={value} onChange={onChange} aria={aria} cls={cls} />
    case 'number':
    case 'money':
      return <input {...aria} className={cls} inputMode="decimal" value={value == null ? '' : String(value)} onChange={(e) => onChange(e.target.value)} />
    case 'date':
      return <input {...aria} type="date" className={cls} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
    case 'select':
      return (
        <select {...aria} className={cls} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)}>
          <option value="">Tanlang…</option>
          {fieldOptions(field).map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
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
                className={`${inline ? 'min-h-8 px-2 text-xs' : 'min-h-10 px-4 text-sm'} rounded-full border ${on ? 'border-primary bg-accent-subtle font-medium text-primary-text' : 'border-line text-muted hover:text-text'}`}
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
      return <input {...aria} className={cls} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
  }
}
