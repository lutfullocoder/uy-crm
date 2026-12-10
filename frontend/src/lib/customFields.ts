import type { CustomField, Lead, Stage } from '../api/types'
import { dateOnly, money, phone } from './format'

export type FieldValue = string | number | boolean | string[] | null | undefined

/** Backend bilan bir xil: null, "" va [] — to'ldirilmagan. `false` (belgi) — to'ldirilgan. */
export const isEmptyValue = (v: unknown) => v == null || v === '' || (Array.isArray(v) && !v.length)

export const fieldOptions = (f: CustomField): string[] => (Array.isArray(f.options) ? (f.options as string[]) : [])

/** Kartada ko'rsatish uchun matn. `userName` — "xodim" turidagi maydon uchun id → ism. */
export function formatFieldValue(f: CustomField, v: unknown, userName?: (id: number) => string | undefined): string {
  if (isEmptyValue(v)) return '—'
  switch (f.field_type) {
    case 'money':
    case 'formula':
      return money(v as number)
    case 'phone':
      return phone(String(v))
    case 'user':
      return userName?.(Number(v)) ?? `Xodim #${v}`
    case 'checkbox':
      return v ? 'Ha' : "Yo'q"
    case 'date':
      return dateOnly(String(v))
    case 'number':
      return money(v as number)
    case 'multiselect':
      return Array.isArray(v) ? v.join(', ') : String(v)
    default:
      return String(v)
  }
}

/** Etapga o'tish uchun to'ldirilmagan maydonlar: etapniki + "har doim majburiy" (backend `missing_required_fields`). */
export function missingFields(stage: Stage, lead: Pick<Lead, 'custom_data'>, fields: CustomField[] | undefined): CustomField[] {
  if (!fields) return []
  const ids = new Set(stage.required_fields ?? [])
  const data = (lead.custom_data ?? {}) as Record<string, unknown>
  return fields.filter((f) => (ids.has(f.id) || f.is_required) && isEmptyValue(data[f.code]))
}

/** Kiritilgan qiymatni API ko'rinishiga keltiradi ("" → null, son matni → son). */
export function toApiValue(f: CustomField, v: FieldValue): FieldValue {
  if (isEmptyValue(v)) return null
  if (f.field_type === 'user') return Number(v)
  if ((f.field_type === 'number' || f.field_type === 'money') && typeof v === 'string') {
    const n = Number(v.replace(/\s/g, '').replace(',', '.'))
    return Number.isFinite(n) ? n : v
  }
  return v
}

/** Joriy foydalanuvchi shu maydonni tahrirlay oladimi (backend `access_for`). */
export const canEditField = (f: CustomField) => (f.my_access ?? 'edit') === 'edit'

/** Maydonlarni guruh bo'yicha (tartib saqlanadi); guruhsizlar — "Boshqa". */
export function groupFields(fields: CustomField[]): [string, CustomField[]][] {
  const map = new Map<string, CustomField[]>()
  for (const f of [...fields].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id - b.id)) {
    const g = f.group?.trim() || 'Boshqa'
    map.set(g, [...(map.get(g) ?? []), f])
  }
  return [...map.entries()]
}
