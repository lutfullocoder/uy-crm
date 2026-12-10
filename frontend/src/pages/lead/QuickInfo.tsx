import { Check, Pencil, X } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useSources, useUpdateLead, useUsers } from '../../api/queries'
import type { Lead } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { ErrorBox } from '../../components/ui'
import { dateTime, money, STATE_LABELS } from '../../lib/format'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'

/** amoCRM uslubidagi qator: chapda nom, o'ngda qiymat (yoki tahrir elementi). */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-2 py-0.5 text-sm">
      <span className="min-w-0 py-1.5 text-muted">{label}</span>
      <div className="min-w-0 px-2 py-1.5 text-text [&:has(select)]:p-0">{children}</div>
    </div>
  )
}

/** Qator ichidagi ro'yxat: oddiy matndek ko'rinadi, ustiga borganda chegara chiqadi. */
const INLINE_SELECT = 'h-8 border-transparent bg-transparent px-2 shadow-none hover:border-line dark:bg-transparent'

function AmountEditor({ lead }: { lead: Lead }) {
  const update = useUpdateLead(lead.id)
  const [edit, setEdit] = useState(false)
  const [amount, setAmount] = useState(lead.amount ?? '')
  const [currency, setCurrency] = useState(lead.currency ?? 'USD')

  function save(e: FormEvent) {
    e.preventDefault()
    update.mutate({ amount: amount === '' ? null : amount, currency }, { onSuccess: () => setEdit(false) })
  }

  if (!edit)
    return (
      <button className="group inline-flex items-center gap-1" onClick={() => setEdit(true)}>
        {money(lead.amount, lead.currency)}
        <Pencil size={12} className="text-faint group-hover:text-primary-text" />
      </button>
    )
  return (
    <form onSubmit={save} className="flex flex-col gap-1">
      <div className="flex gap-1">
        <Input className="h-8 min-w-0 flex-1 py-1" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus aria-label="Summa" />
        <NativeSelect className="h-8 w-20 py-1" value={currency} onChange={(e) => setCurrency(e.target.value as 'USD' | 'UZS')} aria-label="Valyuta">
          <option value="USD">USD</option>
          <option value="UZS">UZS</option>
        </NativeSelect>
      </div>
      <div className="flex gap-1">
        <Button className="p-2" disabled={update.isPending} aria-label="Saqlash"><Check size={14} /></Button>
        <Button type="button" variant="ghost" className="p-2" onClick={() => setEdit(false)} aria-label="Bekor"><X size={14} /></Button>
      </div>
      {update.isError && <ErrorBox error={update.error} />}
    </form>
  )
}

/** «Qo'shimcha» tab: lidning tizim maydonlari (mas'ul, summa, manba, sanalar). */
export function QuickInfo({ lead }: { lead: Lead }) {
  const { hasRole } = useAuth()
  const isRop = hasRole('rop')
  const update = useUpdateLead(lead.id)
  const sources = useSources()
  const users = useUsers(isRop)
  const operators = users.data?.results.filter((u) => u.role === 'operator') ?? []

  return (
    <div className="px-4 py-2">
      <Row label="Mas'ul">
        {isRop ? (
          <NativeSelect
            className={INLINE_SELECT}
            value={lead.responsible?.id ?? ''}
            onChange={(e) => update.mutate({ responsible: e.target.value ? Number(e.target.value) : null })}
            aria-label="Mas'ul"
          >
            <option value="">—</option>
            {operators.map((u) => (
              <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
            ))}
          </NativeSelect>
        ) : (
          (lead.responsible?.full_name ?? '—')
        )}
      </Row>
      <Row label="Ofis menejeri">{lead.office_manager?.full_name ?? '—'}</Row>
      <Row label="Summa">
        <AmountEditor lead={lead} />
      </Row>
      <Row label="Manba">
        <NativeSelect
          className={INLINE_SELECT}
          value={lead.source?.id ?? ''}
          onChange={(e) => update.mutate({ source: e.target.value ? Number(e.target.value) : null })}
          aria-label="Manba"
        >
          <option value="">—</option>
          {sources.data?.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </NativeSelect>
      </Row>
      {lead.campaign && <Row label="Kampaniya">{lead.campaign}</Row>}
      <Row label="Sifat">{lead.quality === 'qualified' ? 'Sifatli' : lead.quality === 'unqualified' ? 'Sifatsiz' : '—'}</Row>
      <Row label="Holat">{STATE_LABELS[lead.state] ?? lead.state}</Row>
      {lead.loss_reason && <Row label="Yo'qotish sababi">{lead.loss_reason.name}</Row>}
      <Row label="Yaratilgan">{dateTime(lead.created_at)}</Row>
      <Row label="Oxirgi harakat">{dateTime(lead.last_activity_at)}</Row>
      {!!lead.repeat_count && <Row label="Qayta tushgan">{lead.repeat_count} marta</Row>}
      {update.isError && <ErrorBox error={update.error} />}
    </div>
  )
}
