import { Ban, CalendarRange, Download, FileText, Pencil, PenLine, Phone, Plus, Trash2, Wallet } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { downloadFile, listOf } from '../../api/client'
import {
  CONTRACT_STATUS,
  SCHEDULE_STATE,
  useContract,
  useCancelContract,
  useContractAction,
  useDeleteContract,
  usePayments,
  useSetSchedule,
} from '../../api/contracts'
import type { Contract } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useDealAction } from '../../api/deals'
import { dateOnly, dateTime, moneyExact as money, phone } from '../../lib/format'
import { ErrorBox, Modal, Skeleton } from '../ui'
import { ContractForm } from './ContractForm'
import { PaymentDialog, PaymentRow } from './Payments'
import { useConfirm } from '../confirmContext'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'

export function ContractStatusBadge({ status }: { status: string }) {
  const s = CONTRACT_STATUS[status] ?? { label: status, cls: 'bg-panel-2' }
  return <span className={`rounded-full px-2 py-1 text-xs font-medium ${s.cls}`}>{s.label}</span>
}

/** To'langan ulush chizig'i. */
export function PaidBar({ c }: { c: Contract }) {
  const t = c.totals
  const price = Number(c.price) || 1
  const paid = (Number(t.paid) / price) * 100
  const pending = (Number(t.pending) / price) * 100
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-panel-2" title={`To'langan ${Math.round(paid)}%`}>
      <div className="bg-success" style={{ width: `${paid}%` }} />
      <div className="bg-warning" style={{ width: `${pending}%` }} />
    </div>
  )
}

/** Shartnoma kartasi (modal): jami, grafik, to'lovlar, amallar. */
export function ContractDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const confirm = useConfirm()
  const { hasRole } = useAuth()
  const seller = hasRole('rop', 'office_manager')
  const q = useContract(id)
  const payments = usePayments({ contract: id })
  const act = useContractAction()
  const del = useDeleteContract()
  const [edit, setEdit] = useState(false)
  const [schedule, setSchedule] = useState(false)
  const [pay, setPay] = useState(false)
  const [cancel, setCancel] = useState(false)
  const isRop = hasRole('rop')
  const deal = useDealAction()

  const c = q.data
  if (!c) {
    return (
      <Modal title="Shartnoma" onClose={onClose} wide>
        {q.isError ? <ErrorBox error={q.error} onRetry={() => q.refetch()} /> : <Skeleton lines={8} />}
      </Modal>
    )
  }
  const t = c.totals
  const draft = c.status === 'draft'
  const plist = listOf(payments.data)
  const hasPayments = plist.length > 0

  return (
    <Modal title={`Shartnoma ${c.number}`} onClose={onClose} wide>
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="font-semibold">{c.client_name}</div>
            {c.client_phone && (
              <a href={`tel:${c.client_phone}`} className="inline-flex items-center gap-1 text-xs text-primary-text hover:underline">
                <Phone size={12} /> {phone(c.client_phone)}
              </a>
            )}
            <div className="text-xs text-muted">{c.apartment}</div>
            <div className="text-xs text-muted">
              {dateOnly(c.contract_date)} · {c.months ? `${c.months} oyga bo'lib` : "To'liq to'lov"}
              {' '}· <Link to={`/leads/${c.lead}`} className="text-primary-text hover:underline" onClick={onClose}>Lid kartasi</Link>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <ContractStatusBadge status={c.status} />
            {c.cancel_requested && c.status !== 'cancelled' && (
              <span className="rounded-full bg-warning/15 px-2 py-1 text-xs font-medium text-warning-text">ROP tasdig'i kutilmoqda</span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Tile label="Summa" value={money(c.price, c.currency)} />
          <Tile label="To'langan" value={money(t.paid, c.currency)} cls="text-success-text" />
          <Tile label="Qoldiq" value={money(t.remaining, c.currency)} />
          <Tile label="Muddati o'tgan" value={money(t.overdue, c.currency)} cls={Number(t.overdue) > 0 ? 'text-danger-text' : ''} />
        </div>
        <PaidBar c={c} />
        {Number(t.pending) > 0 && <div className="text-xs text-warning-text">Tasdiq kutmoqda: {money(t.pending, c.currency)}</div>}
        {t.next_due_date && (
          <div className="text-xs text-muted">
            Keyingi to'lov: <b>{dateOnly(t.next_due_date)}</b> — {money(t.next_due_amount, c.currency)}
          </div>
        )}

        {seller && (
          <div className="flex flex-wrap gap-2">
            {c.status === 'signed' && (
              <Button  onClick={() => setPay(true)}>
                <Wallet size={16} /> To'lov kiritish
              </Button>
            )}
            {c.status !== 'cancelled' && (
              <Button variant="outline" onClick={() => setEdit(true)}>
                <Pencil size={15} /> {draft ? 'Tahrirlash' : 'Izoh'}
              </Button>
            )}
            {draft && (
              <Button variant="outline" onClick={() => setSchedule(true)}>
                <CalendarRange size={15} /> Grafikni qo'lda
              </Button>
            )}
            <Button variant="outline" disabled={act.isPending} onClick={() => act.mutate({ id: c.id, action: 'generate' })}>
              <FileText size={15} /> {c.has_document ? 'Word qayta yaratish' : 'Word yaratish'}
            </Button>
            {draft && (
              <Button
 variant="outline"
                disabled={act.isPending}
                onClick={async () => (await confirm({ title: 'Shartnoma imzolandimi?', message: "Imzolangandan keyin grafik va shartlar o'zgarmaydi, faqat izoh tahrirlanadi.", confirmLabel: 'Imzolandi' })) && act.mutate({ id: c.id, action: 'sign' })}
              >
                <PenLine size={15} /> Imzolandi
              </Button>
            )}
            {c.status !== 'cancelled' && !c.cancel_requested && (
              <Button variant="ghost" className="text-danger-text" onClick={() => setCancel(true)}>
                <Ban size={15} /> Bekor qilish
              </Button>
            )}
            {draft && !hasPayments && (
              <Button
 variant="ghost" className="text-danger-text"
                disabled={del.isPending}
                onClick={async () => (await confirm({ title: "Loyiha shartnoma o'chirilsinmi?", message: "Shartnoma va grafigi butunlay o'chadi, qaytarib bo'lmaydi.", confirmLabel: "O'chirish", danger: true })) && del.mutate(c.id, { onSuccess: onClose })}
              >
                <Trash2 size={15} /> O'chirish
              </Button>
            )}
          </div>
        )}
        {c.cancel_requested && c.status !== 'cancelled' && isRop && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-warning/40 bg-warning/15 p-2 text-xs">
            <span className="flex-1 text-warning-text">Ofis menejeri sotuvni bekor qilishni so'radi{c.cancel_reason ? `: ${c.cancel_reason}` : ''}</span>
            <Button variant="destructive" disabled={deal.isPending} onClick={async () => (await confirm({ title: 'Bekor qilish tasdiqlansinmi?', message: "Sotuv va shartnoma bekor bo'ladi, kvartira bo'shaydi. Qaytarib bo'lmaydi.", confirmLabel: 'Tasdiqlash', danger: true })) && deal.mutate({ kind: 'sales', id: c.sale, action: 'approve-cancel' })}>
              Tasdiqlash
            </Button>
            <Button variant="outline" disabled={deal.isPending} onClick={() => deal.mutate({ kind: 'sales', id: c.sale, action: 'reject-cancel' })}>
              Rad etish
            </Button>
          </div>
        )}
        {deal.isError && <ErrorBox error={deal.error} />}
        {c.has_document && (
          <button className="inline-flex items-center gap-1 text-primary-text hover:underline" onClick={() => downloadFile(`/contracts/${c.id}/document/`)}>
            <Download size={14} /> Shartnoma (.docx) · {dateTime(c.document_generated_at)}
          </button>
        )}
        {(act.isError || del.isError) && <ErrorBox error={act.error ?? del.error} />}
        {c.status === 'cancelled' && c.cancel_reason && <div className="text-xs text-danger-text">Bekor qilish sababi: {c.cancel_reason}</div>}
        {c.note && <div className="rounded-lg bg-panel-2 p-2 text-xs text-muted">{c.note}</div>}

        <div>
          <h3 className="mb-1 font-semibold">To'lov grafigi</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-muted">
                <tr>
                  <th className="py-1 pr-2">№</th>
                  <th className="pr-2">Sana</th>
                  <th className="pr-2 text-right">Summa</th>
                  <th className="pr-2 text-right">To'langan</th>
                  <th className="text-right">Holat</th>
                </tr>
              </thead>
              <tbody>
                {c.schedule.map((s) => {
                  const st = SCHEDULE_STATE[s.state] ?? { label: s.state, cls: '' }
                  return (
                    <tr key={s.id} className="border-t border-line">
                      <td className="py-1 pr-2">{s.number === 0 ? 'Boshl.' : s.number}</td>
                      <td className="pr-2">{dateOnly(s.due_date)}</td>
                      <td className="pr-2 text-right">{money(s.amount)}</td>
                      <td className="pr-2 text-right">{Number(s.paid_amount) ? money(s.paid_amount) : '—'}</td>
                      <td className={`text-right ${st.cls}`}>{st.label}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h3 className="mb-1 font-semibold">To'lovlar</h3>
          <div className="space-y-2">
            {plist.map((p) => (
              <PaymentRow key={p.id} p={p} />
            ))}
            {payments.data && !hasPayments && <div className="text-xs text-muted">Hali to'lov yo'q</div>}
          </div>
        </div>
      </div>
      {edit && <ContractForm contract={c} onClose={() => setEdit(false)} />}
      {schedule && <ScheduleEditor c={c} onClose={() => setSchedule(false)} />}
      {pay && <PaymentDialog contract={c} onClose={() => setPay(false)} />}
      {cancel && <CancelDialog c={c} rop={isRop} onClose={() => setCancel(false)} />}
    </Modal>
  )
}

function Tile({ label, value, cls = '' }: { label: string; value: string; cls?: string }) {
  return (
    <div className="rounded-lg bg-panel-2 p-2">
      <div className="text-xs text-muted">{label}</div>
      <div className={`font-semibold ${cls}`}>{value}</div>
    </div>
  )
}

/** Grafikni qo'lda tuzish: jami shartnoma summasiga teng bo'lishi shart. */
function ScheduleEditor({ c, onClose }: { c: Contract; onClose: () => void }) {
  const save = useSetSchedule()
  const [rows, setRows] = useState(() => c.schedule.map((s) => ({ due_date: s.due_date, amount: s.amount })))
  const total = rows.reduce((a, r) => a + (Number(r.amount) || 0), 0)
  const diff = Number(c.price) - total
  const upd = (i: number, k: 'due_date' | 'amount', v: string) => setRows((p) => p.map((r, j) => (j === i ? { ...r, [k]: v } : r)))

  return (
    <Modal title="Grafikni qo'lda tuzish" onClose={onClose}>
      <form
        className="space-y-2 text-sm"
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate({ id: c.id, rows }, { onSuccess: onClose })
        }}
      >
        <p className="text-xs text-muted">Birinchi qator — boshlang'ich to'lov. Jami {money(c.price, c.currency)} bo'lishi kerak.</p>
        <div className="max-h-[50vh] space-y-2 overflow-y-auto">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-8 text-xs text-muted">{i === 0 ? 'Bsh' : i}</span>
              <Input type="date" required className="py-1" value={r.due_date} onChange={(e) => upd(i, 'due_date', e.target.value)} />
              <Input type="number" min={0} step="any" required className="py-1" value={r.amount} onChange={(e) => upd(i, 'amount', e.target.value)} />
              <Button type="button" variant="ghost" className="p-1" aria-label="O'chirish" onClick={() => setRows((p) => p.filter((_, j) => j !== i))}>
                <Trash2 size={14} />
              </Button>
            </div>
          ))}
        </div>
        <Button
          type="button"
 variant="ghost" className="text-xs"
          onClick={() => setRows((p) => [...p, { due_date: p.at(-1)?.due_date ?? c.contract_date, amount: diff > 0 ? diff.toFixed(2) : '0' }])}
        >
          <Plus size={14} /> Qator qo'shish
        </Button>
        <div className={`text-xs ${Math.abs(diff) < 0.01 ? 'text-success-text' : 'text-danger-text'}`}>
          Jami: {money(total.toFixed(2), c.currency)}
          {Math.abs(diff) >= 0.01 && ` · farq ${money(diff.toFixed(2), c.currency)}`}
        </div>
        {save.isError && <ErrorBox error={save.error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Bekor</Button>
          <Button  disabled={save.isPending || Math.abs(diff) >= 0.01 || !rows.length}>Saqlash</Button>
        </div>
      </form>
    </Modal>
  )
}

/** Sotuvni bekor qilish: ROP — darhol, ofis menejeri — ROP tasdig'iga so'rov. */
function CancelDialog({ c, rop, onClose }: { c: Contract; rop: boolean; onClose: () => void }) {
  const cancel = useCancelContract()
  const [reason, setReason] = useState('')
  const [refund, setRefund] = useState('')
  function submit(e: FormEvent) {
    e.preventDefault()
    cancel.mutate({ id: c.id, body: { reason: reason.trim(), refund_amount: refund || null } }, { onSuccess: onClose })
  }
  return (
    <Modal title="Shartnomani bekor qilish" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 text-sm">
        <p className="text-xs text-muted">
          {rop
            ? "Sotuv va shartnoma darhol bekor bo'ladi, kvartira bo'shaydi. Qaytarib bo'lmaydi."
            : "So'rov ROP'ga yuboriladi. U tasdiqlagach sotuv va shartnoma bekor bo'ladi."}
        </p>
        <div>
          <Label className="mb-1.5" htmlFor="cc-reason">Sabab *</Label>
          <Textarea id="cc-reason" className="min-h-16" value={reason} onChange={(e) => setReason(e.target.value)} required />
        </div>
        <div>
          <Label className="mb-1.5" htmlFor="cc-refund">Qaytariladigan summa ({c.currency})</Label>
          <Input id="cc-refund"  inputMode="decimal" value={refund} onChange={(e) => setRefund(e.target.value.replace(',', '.'))} />
          <div className="mt-1 text-xs text-muted">To'langan: {money(c.totals.paid, c.currency)}</div>
        </div>
        {cancel.isError && <ErrorBox error={cancel.error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Yopish</Button>
          <Button variant="destructive" disabled={cancel.isPending || !reason.trim()}>
            {rop ? 'Bekor qilish' : "So'rov yuborish"}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
