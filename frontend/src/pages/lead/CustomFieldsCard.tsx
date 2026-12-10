import { useState, type FormEvent } from 'react'
import { ApiError } from '../../api/client'
import { useCustomFields } from '../../api/config'
import { useUpdateLead, useUsers } from '../../api/queries'
import type { CustomField, Lead } from '../../api/types'
import { CustomFieldInput } from '../../components/CustomFieldInput'
import { ErrorBox, Skeleton } from '../../components/ui'
import { canEditField, formatFieldValue, groupFields, isEmptyValue, toApiValue, type FieldValue } from '../../lib/customFields'
import { Button } from '@/components/ui/button'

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

/** amoCRM uslubi: maydonlar doim tahrirga ochiq qatorlar; biror qiymat o'zgarsa pastda «Saqlash» paneli chiqadi. */
export function CustomFieldsPanel({ fields, lead }: { fields: CustomField[]; lead: Lead }) {
  const update = useUpdateLead(lead.id)
  const users = useUsers(fields.some((f) => f.field_type === 'user'))
  const userName = (id: number) => users.data?.results.find((u) => u.id === id)?.full_name
  const data = (lead.custom_data ?? {}) as Record<string, FieldValue>
  // Tahrir boshlangandagi qiymatlar (409 tekshiruvi uchun) va o'zgartirilganlari.
  const [draft, setDraft] = useState<Record<string, FieldValue>>({})
  const [base, setBase] = useState<Record<string, FieldValue>>({})
  const conflicts = conflictFields(update.error)
  const errors = fieldErrors(update.error)
  const dirty = Object.keys(draft).length > 0

  function change(f: CustomField, v: FieldValue) {
    if (!(f.code in base)) setBase({ ...base, [f.code]: data[f.code] ?? null })
    setDraft({ ...draft, [f.code]: v })
  }
  function cancel() {
    setDraft({})
    setBase({})
    update.reset()
  }

  function save(e: FormEvent) {
    e.preventDefault()
    // Faqat o'zgargan maydonlar yuboriladi — lentada har biri alohida yoziladi.
    const changed: Record<string, FieldValue> = {}
    for (const f of fields) {
      if (!(f.code in draft)) continue
      const v = toApiValue(f, draft[f.code])
      if (JSON.stringify(v ?? null) !== JSON.stringify(data[f.code] ?? null)) changed[f.code] = v
    }
    if (!Object.keys(changed).length) return cancel()
    const baseData = Object.fromEntries(Object.keys(changed).map((code) => [code, base[code] ?? null]))
    update.mutate({ custom_data: changed, base_custom_data: baseData }, { onSuccess: () => { setDraft({}); setBase({}) } })
  }

  const groups = groupFields(fields)
  return (
    <form onSubmit={save} className="flex min-h-full flex-col">
      <div className="flex-1 divide-y divide-line px-4">
        {groups.map(([group, list]) => (
          <section key={group} aria-label={group} className="py-3">
            <h4 className="pb-1 text-xs font-semibold uppercase tracking-wide text-primary-text">{group}</h4>
            <dl>
              {list.map((f) => {
                const id = `cf-${f.code}`
                const value = f.code in draft ? draft[f.code] : data[f.code]
                const empty = isEmptyValue(data[f.code])
                return (
                  <div key={f.code} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-2 py-0.5">
                    <dt className="min-w-0 pt-1.5 text-sm text-muted">
                      <label htmlFor={canEditField(f) ? id : undefined} className="break-words">
                        {f.name}
                        {f.is_required && empty && <span className="text-danger-text"> *</span>}
                      </label>
                    </dt>
                    <dd className="min-w-0">
                      {canEditField(f) ? (
                        <CustomFieldInput id={id} field={f} value={value} invalid={!!errors[f.code]} inline onChange={(v) => change(f, v)} />
                      ) : (
                        <div className={`px-2 py-1.5 text-sm ${empty ? 'text-faint' : 'text-text'}`}>{formatFieldValue(f, data[f.code], userName)}</div>
                      )}
                      {errors[f.code] && <p className="px-2 text-xs text-danger-text">{errors[f.code]}</p>}
                    </dd>
                  </div>
                )
              })}
            </dl>
          </section>
        ))}
      </div>
      {dirty && (
        <div className="sticky bottom-0 space-y-2 border-t border-line bg-card-head px-4 py-3">
          {conflicts && (
            <div className="rounded-lg bg-warning/15 px-4 py-2 text-sm text-warning-text" role="alert">
              Siz tahrirlayotgan paytda boshqa xodim yangiladi:{' '}
              {Object.entries(conflicts).map(([code, v]) => {
                const f = fields.find((x) => x.code === code)
                return `${f?.name ?? code} — ${f ? formatFieldValue(f, v, userName) : String(v ?? '—')}`
              }).join('; ')}
              . Yangi qiymatni ko'rib, qayta saqlang.
              <button type="button" className="ml-2 font-medium underline" onClick={() => { update.reset(); setBase(Object.fromEntries(Object.keys(base).map((k) => [k, data[k] ?? null]))) }}>
                Tushundim
              </button>
            </div>
          )}
          {update.isError && !conflicts && !Object.keys(errors).length && <ErrorBox error={update.error} />}
          <div className="flex gap-2">
            <Button disabled={update.isPending}>{update.isPending ? 'Saqlanmoqda…' : 'Saqlash'}</Button>
            <Button type="button" variant="ghost" onClick={cancel}>Bekor qilish</Button>
          </div>
        </div>
      )}
    </form>
  )
}

export function CustomFieldsSection({ section, lead }: { section: 'operator' | 'office'; lead: Lead }) {
  const query = useCustomFields()
  const list = (query.data ?? []).filter((f) => (f.section ?? 'operator') === section)
  if (query.isPending) return <div className="p-4"><Skeleton lines={4} /></div>
  if (query.isError) return <div className="p-4"><ErrorBox error={query.error} onRetry={() => query.refetch()} /></div>
  if (!list.length) return <p className="p-4 text-sm text-muted">Bu bo'limda maydon yo'q. ROP ularni Sozlamalar → Maydonlar'da qo'shadi.</p>
  return <CustomFieldsPanel key={lead.id} fields={list} lead={lead} />
}
