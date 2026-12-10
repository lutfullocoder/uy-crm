import { Check, Pencil, X } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useLeadTasks, useSources, useUpdateLead, useUsers } from '../../api/queries'
import type { Lead } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { TaskItem } from '../../components/TaskItem'
import { ErrorBox, Skeleton } from '../../components/ui'
import { dateTime, money, STATE_LABELS } from '../../lib/format'
import { TagEditor } from './TagEditor'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <span className="shrink-0 text-muted">{label}</span>
      <span className="min-w-0 text-right font-medium text-text">{children}</span>
    </div>
  )
}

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
        <Pencil size={12} className="text-muted group-hover:text-primary-text" />
      </button>
    )
  return (
    <form onSubmit={save} className="flex flex-col items-end gap-1">
      <div className="flex gap-1">
        <Input className="w-28 py-1" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus aria-label="Summa" />
        <NativeSelect className="w-20 py-1" value={currency} onChange={(e) => setCurrency(e.target.value as 'USD' | 'UZS')} aria-label="Valyuta">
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

export function QuickInfo({ lead, onAddTask }: { lead: Lead; onAddTask?: () => void }) {
  const { hasRole } = useAuth()
  const isRop = hasRole('rop')
  const update = useUpdateLead(lead.id)
  const sources = useSources()
  const users = useUsers(isRop)
  const tasks = useLeadTasks(lead.id)
  const operators = users.data?.results.filter((u) => u.role === 'operator') ?? []

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h3 className="mb-2 text-sm font-semibold">Ochiq vazifalar</h3>
        <div className="space-y-2">
          {tasks.data?.results.map((t) => (
            <TaskItem key={t.id} task={t} />
          ))}
          {tasks.data && !tasks.data.results.length && (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-warning/15 px-4 py-2 text-xs text-warning-text">
              Ochiq vazifa yo'q
              {onAddTask && (
                <button type="button" className="font-medium underline underline-offset-2 hover:no-underline" onClick={onAddTask}>
                  Vazifa qo'shish
                </button>
              )}
            </div>
          )}
          {tasks.isPending && <Skeleton lines={2} />}
        </div>
      </Card>

      <Card className="divide-y divide-line p-4">
        <Row label="Holat">{STATE_LABELS[lead.state] ?? lead.state}</Row>
        <Row label="Etapda">{lead.days_in_stage} kun</Row>
        <Row label="Summa">
          <AmountEditor lead={lead} />
        </Row>
        <Row label="Mas'ul">
          {isRop ? (
            <NativeSelect
              className="w-40 py-1 text-right"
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
        <Row label="Manba">
          <NativeSelect
            className="w-40 py-1 text-right"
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
        {lead.loss_reason && <Row label="Yo'qotish sababi">{lead.loss_reason.name}</Row>}
        <TagEditor lead={lead} />
        <Row label="Yaratilgan">{dateTime(lead.created_at)}</Row>
        <Row label="Oxirgi harakat">{dateTime(lead.last_activity_at)}</Row>
        {!!lead.repeat_count && <Row label="Qayta tushgan">{lead.repeat_count} marta</Row>}
        {update.isError && <ErrorBox error={update.error} />}
      </Card>
    </div>
  )
}
