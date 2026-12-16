import { Check, Pencil, X } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useSources, useUpdateLead, useUsers } from '../../api/queries'
import type { Lead } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { ErrorBox } from '../../components/ui'
import { money, phone } from '../../lib/format'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/ui/select-field'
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

/** Qator ichidagi ro'yxat: qo'shimcha maydonlar bilan bir xil — tinch holatda ramkasiz. */
const INLINE_SELECT = 'h-8 border-transparent bg-transparent px-2 shadow-none max-md:border-line-soft hover:border-line hover:bg-panel-2/50 focus-visible:border-ring focus-visible:bg-panel-2 data-[state=open]:border-ring data-[state=open]:bg-panel-2 dark:bg-transparent'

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
        <SelectField className="h-8 w-20 py-1" value={currency} onChange={(e) => setCurrency(e.target.value as 'USD' | 'UZS')} aria-label="Valyuta">
          <option value="USD">USD</option>
          <option value="UZS">UZS</option>
        </SelectField>
      </div>
      <div className="flex gap-1">
        <Button className="p-2" disabled={update.isPending} aria-label="Saqlash"><Check size={14} /></Button>
        <Button type="button" variant="ghost" className="p-2" onClick={() => setEdit(false)} aria-label="Bekor"><X size={14} /></Button>
      </div>
      {update.isError && <ErrorBox error={update.error} />}
    </form>
  )
}

/** «Asosiy» tab tepasi: telefonlar, mas'ul, manba va summa (qolgan tizim maydonlari kartada ko'rsatilmaydi). */
export function QuickInfo({ lead, onEditContact }: { lead: Lead; onEditContact: () => void }) {
  const { hasRole } = useAuth()
  const isRop = hasRole('rop')
  const update = useUpdateLead(lead.id)
  const sources = useSources()
  const users = useUsers(isRop)
  const operators = users.data?.results.filter((u) => u.role === 'operator') ?? []

  return (
    <div className="px-4 py-2">
      <Row label="Telefon">
        <div className="flex items-start justify-between gap-2">
          <ul className="min-w-0 space-y-0.5 tabular-nums">
            {lead.contact.phones.length ? lead.contact.phones.map((p) => <li key={p} className="truncate">{phone(p)}</li>) : <li className="text-muted">—</li>}
          </ul>
          <button type="button" onClick={onEditContact} className="shrink-0 text-xs font-medium text-primary-text hover:underline">
            Tahrirlash
          </button>
        </div>
      </Row>
      <Row label="Mas'ul">
        {isRop ? (
          <SelectField
            className={INLINE_SELECT}
            value={lead.responsible?.id ?? ''}
            onChange={(e) => update.mutate({ responsible: e.target.value ? Number(e.target.value) : null })}
            aria-label="Mas'ul"
          >
            <option value="">—</option>
            {operators.map((u) => (
              <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
            ))}
          </SelectField>
        ) : (
          (lead.responsible?.full_name ?? '—')
        )}
      </Row>
      <Row label="Manba">
        <SelectField
          className={INLINE_SELECT}
          value={lead.source?.id ?? ''}
          onChange={(e) => update.mutate({ source: e.target.value ? Number(e.target.value) : null })}
          aria-label="Manba"
        >
          <option value="">—</option>
          {sources.data?.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </SelectField>
      </Row>
      <Row label="Summa">
        <AmountEditor lead={lead} />
      </Row>
      {update.isError && <ErrorBox error={update.error} />}
    </div>
  )
}
