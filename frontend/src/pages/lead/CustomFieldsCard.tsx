import { Pencil } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ApiError } from '../../api/client'
import { useCustomFields } from '../../api/config'
import { useUpdateLead, useUsers } from '../../api/queries'
import type { CustomField, Lead } from '../../api/types'
import { CustomFieldInput } from '../../components/CustomFieldInput'
import { ErrorBox, Skeleton } from '../../components/ui'
import { canEditField, formatFieldValue, groupFields, isEmptyValue, toApiValue, type FieldValue } from '../../lib/customFields'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Card } from '@/components/ui/card'

const SECTION_TITLE: Record<string, string> = { operator: "Qo'shimcha ma'lumot", office: 'Ofis kartochkasi' }

/** 400 javobidagi maydon xatolari: {"custom_data": {"kod": "xabar"}} */
function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !err.data || typeof err.data !== 'object') return {}
  const cd = (err.data as { custom_data?: unknown }).custom_data
  return cd && typeof cd === 'object' ? (cd as Record<string, string>) : {}
}

/** 409 javobidagi to'qnashuvlar: {"conflicts": {"kod": joriy qiymat}} */
function conflictFields(err: unknown): Record<string, unknown> | null {
  if (!(err instanceof ApiError) || err.status !== 409 || !err.data || typeof err.data !== 'object') return null
  const c = (err.data as { conflicts?: unknown }).conflicts
  return c && typeof c === 'object' ? (c as Record<string, unknown>) : null
}

function SectionCard({ title, fields, lead }: { title: string; fields: CustomField[]; lead: Lead }) {
  const update = useUpdateLead(lead.id)
  const users = useUsers(fields.some((f) => f.field_type === 'user'))
  const userName = (id: number) => users.data?.results.find((u) => u.id === id)?.full_name
  const editable = fields.filter(canEditField)
  const data = (lead.custom_data ?? {}) as Record<string, FieldValue>
  const [draft, setDraft] = useState<Record<string, FieldValue> | null>(null)
  const [draftBase, setDraftBase] = useState<Record<string, FieldValue> | null>(null)
  const conflicts = conflictFields(update.error)
  const errors = fieldErrors(update.error)
  const filled = fields.filter((f) => !isEmptyValue(data[f.code])).length

  function save(e: FormEvent) {
    e.preventDefault()
    if (!draft) return
    // Faqat o'zgargan maydonlar yuboriladi — lentada har biri alohida yoziladi.
    const changed: Record<string, FieldValue> = {}
    for (const f of editable) {
      const v = toApiValue(f, draft[f.code])
      if (JSON.stringify(v ?? null) !== JSON.stringify(data[f.code] ?? null)) changed[f.code] = v
    }
    if (!Object.keys(changed).length) return setDraft(null)
    // Tahrir boshlangandagi qiymatlar: shu orada boshqa xodim o'zgartirgan bo'lsa server 409 qaytaradi.
    const base = Object.fromEntries(Object.keys(changed).map((code) => [code, draftBase?.[code] ?? null]))
    update.mutate({ custom_data: changed, base_custom_data: base }, { onSuccess: () => setDraft(null) })
  }

  return (
    <Card asChild><section className="p-4" aria-label={title}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          {title} <span className="font-normal text-muted">{filled}/{fields.length}</span>
        </h3>
        {!draft && editable.length > 0 && (
          <Button variant="ghost" className="h-10 px-2 text-xs" onClick={() => { update.reset(); setDraft({ ...data }); setDraftBase({ ...data }) }}>
            <Pencil size={14} /> Tahrirlash
          </Button>
        )}
      </div>

      {draft ? (
        <form onSubmit={save} className="space-y-4">
          {groupFields(editable).map(([group, list]) => (
            <fieldset key={group} className="space-y-2">
              <legend className="mb-1 text-xs font-medium uppercase tracking-wide text-muted">{group}</legend>
              {list.map((f) => {
                const id = `cf-${f.code}`
                return (
                  <div key={f.code}>
                    <Label className="mb-1.5" htmlFor={id}>
                      {f.name}
                      {f.is_required && <span className="text-danger-text"> *</span>}
                    </Label>
                    <CustomFieldInput
                      id={id}
                      field={f}
                      value={draft[f.code]}
                      invalid={!!errors[f.code]}
                      onChange={(v) => setDraft({ ...draft, [f.code]: v })}
                    />
                    {errors[f.code] && <p className="mt-1 text-xs text-danger-text">{errors[f.code]}</p>}
                  </div>
                )
              })}
            </fieldset>
          ))}
          {conflicts && (
            <div className="rounded-lg bg-warning/15 px-4 py-2 text-sm text-warning-text" role="alert">
              Siz tahrirlayotgan paytda boshqa xodim yangiladi:{' '}
              {Object.entries(conflicts).map(([code, v]) => {
                const f = fields.find((x) => x.code === code)
                return `${f?.name ?? code} — ${f ? formatFieldValue(f, v, userName) : String(v ?? '—')}`
              }).join('; ')}
              . Yangi qiymatni ko'rib, qayta saqlang.
              <button type="button" className="ml-2 font-medium underline" onClick={() => { update.reset(); setDraftBase({ ...data }) }}>
                Tushundim
              </button>
            </div>
          )}
          {update.isError && !conflicts && !Object.keys(errors).length && <ErrorBox error={update.error} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setDraft(null)}>Bekor qilish</Button>
            <Button  disabled={update.isPending}>{update.isPending ? 'Saqlanmoqda…' : 'Saqlash'}</Button>
          </div>
        </form>
      ) : (
        <div className="space-y-2">
          {groupFields(fields).map(([group, list]) => (
            <dl key={group} className="divide-y divide-line">
              {groupFields(fields).length > 1 && <div className="pb-1 pt-2 text-xs font-medium uppercase tracking-wide text-muted">{group}</div>}
              {list.map((f) => {
                const empty = isEmptyValue(data[f.code])
                return (
                  <div key={f.code} className="flex items-start justify-between gap-4 py-2 text-sm">
                    <dt className="shrink-0 text-muted">
                      {f.name}
                      {f.is_required && empty && <span className="text-danger-text"> *</span>}
                    </dt>
                    <dd className={`min-w-0 text-right ${empty ? 'text-muted' : 'font-medium text-text'}`}>{formatFieldValue(f, data[f.code], userName)}</dd>
                  </div>
                )
              })}
            </dl>
          ))}
        </div>
      )}
    </section></Card>
  )
}

/** Lid kartasidagi qo'shimcha maydonlar (Sozlamalar → Maydonlar). Bo'limlar: operator va ofis. */
export function CustomFieldsCard({ lead }: { lead: Lead }) {
  const fields = useCustomFields()
  if (fields.isPending) return <Card className="p-4"><Skeleton lines={3} /></Card>
  if (fields.isError) return <ErrorBox error={fields.error} onRetry={() => fields.refetch()} />
  const sections = (['operator', 'office'] as const)
    .map((s) => [s, fields.data.filter((f) => (f.section ?? 'operator') === s)] as const)
    .filter(([, list]) => list.length)
  if (!sections.length) return null
  return (
    <>
      {sections.map(([s, list]) => (
        <SectionCard key={s} title={SECTION_TITLE[s]} fields={list} lead={lead} />
      ))}
    </>
  )
}
