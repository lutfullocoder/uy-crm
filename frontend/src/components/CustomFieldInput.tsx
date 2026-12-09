import type { CustomField } from '../api/types'
import { fieldOptions, type FieldValue } from '../lib/customFields'

/** Qo'shimcha maydon turiga qarab kiritish elementi (matn, son, sana, ro'yxat, belgi). */
export function CustomFieldInput({ field, value, onChange, id, invalid }: {
  field: CustomField
  value: FieldValue
  onChange: (v: FieldValue) => void
  id: string
  invalid?: boolean
}) {
  const aria = { id, 'aria-invalid': invalid || undefined }
  const cls = `input ${invalid ? 'border-danger' : ''}`
  switch (field.field_type) {
    case 'number':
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
                className={`min-h-10 rounded-full border px-4 text-sm ${on ? 'border-primary bg-primary/15 font-medium text-primary-text' : 'border-line text-muted hover:text-text'}`}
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
            <button
              key={l}
              type="button"
              aria-pressed={value === v}
              onClick={() => onChange(value === v ? null : v)}
              className={value === v ? 'btn-primary flex-1' : 'btn-outline flex-1'}
            >
              {l}
            </button>
          ))}
        </div>
      )
    default:
      return <input {...aria} className={cls} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
  }
}
