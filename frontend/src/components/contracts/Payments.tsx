import { Check, Paperclip, X } from 'lucide-react'
import { useState } from 'react'
import { downloadFile } from '../../api/client'
import { PAYMENT_METHODS, PAYMENT_STATUS, useAddPayment, usePaymentReview } from '../../api/contracts'
import type { Contract, Payment } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { dateOnly, moneyExact as money } from '../../lib/format'
import { todayYmd } from '../../lib/dates'
import { ErrorBox, Modal } from '../ui'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'

/** To'lov kiritish: chek bilan (multipart). ROP chekisiz ham kirita oladi. */
export function PaymentDialog({ contract, onClose }: { contract: Contract; onClose: () => void }) {
  const { hasRole } = useAuth()
  const add = useAddPayment()
  const t = contract.totals
  const [amount, setAmount] = useState(t.next_due_amount ?? '')
  const [paidAt, setPaidAt] = useState(todayYmd())
  const [method, setMethod] = useState('cash')
  const [rate, setRate] = useState('')
  const [note, setNote] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const needReceipt = !hasRole('rop')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const fd = new FormData()
    fd.append('contract', String(contract.id))
    fd.append('amount', amount)
    fd.append('paid_at', paidAt)
    fd.append('method', method)
    if (rate) fd.append('exchange_rate', rate)
    if (note) fd.append('note', note)
    if (file) fd.append('receipt', file)
    add.mutate(fd, { onSuccess: onClose })
  }

  return (
    <Modal title={`To'lov · ${contract.number}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 text-sm">
        <div className="rounded-lg bg-panel-2 p-4 text-xs text-muted">
          Qoldiq: <b>{money(t.remaining, contract.currency)}</b>
          {Number(t.pending) > 0 && <> · tasdiq kutmoqda {money(t.pending, contract.currency)}</>}
          {t.next_due_date && <> · keyingi: {dateOnly(t.next_due_date)}</>}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <label className="block">
            <Label asChild><span className="mb-1.5">Summa ({contract.currency})</span></Label>
            <Input type="number" min={0} step="any" required  value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label className="block">
            <Label asChild><span className="mb-1.5">Sana</span></Label>
            <Input type="date" required max={todayYmd()}  value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
          </label>
          <label className="block">
            <Label asChild><span className="mb-1.5">Usul</span></Label>
            <NativeSelect  value={method} onChange={(e) => setMethod(e.target.value)}>
              {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </NativeSelect>
          </label>
          <label className="block">
            <Label asChild><span className="mb-1.5">Kurs (ixtiyoriy)</span></Label>
            <Input type="number" min={0} step="any"  value={rate} onChange={(e) => setRate(e.target.value)} placeholder="1 USD = … so'm" />
          </label>
        </div>
        <label className="block">
          <Label asChild><span className="mb-1.5">Chek (PDF, JPG, PNG){needReceipt ? ' *' : ''}</span></Label>
          <input type="file" accept=".pdf,.jpg,.jpeg,.png" required={needReceipt} className="block w-full text-sm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <label className="block">
          <Label asChild><span className="mb-1.5">Izoh</span></Label>
          <Input  value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {needReceipt && <p className="text-xs text-muted">To'lov ROP tasdiqlagandan keyin hisobga o'tadi.</p>}
        {add.isError && <ErrorBox error={add.error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Bekor</Button>
          <Button  disabled={add.isPending}>Saqlash</Button>
        </div>
      </form>
    </Modal>
  )
}

/** Bitta to'lov qatori: holat, chek, ROP uchun tasdiq/rad. */
export function PaymentRow({ p, onOpenContract }: { p: Payment; onOpenContract?: (id: number) => void }) {
  const { hasRole } = useAuth()
  const review = usePaymentReview()
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const st = PAYMENT_STATUS[p.status] ?? { label: p.status, cls: '' }

  return (
    <div className="rounded-lg border border-line p-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <b>{money(p.amount, p.currency)}</b>
          <span className="text-xs text-muted">
            {' '}· {dateOnly(p.paid_at)} · {PAYMENT_METHODS[p.method ?? ''] ?? p.method}
            {onOpenContract && (
              <>
                {' '}·{' '}
                <button className="text-primary-text hover:underline" onClick={() => onOpenContract(p.contract)}>
                  {p.contract_number}
                </button>
              </>
            )}
          </span>
        </div>
        <span className={`rounded-full px-2 py-1 text-xs ${st.cls}`}>{st.label}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        {p.created_by_name && <span>Kiritdi: {p.created_by_name}</span>}
        {p.exchange_rate && <span>Kurs: {Number(p.exchange_rate)}</span>}
        {p.note && <span>{p.note}</span>}
        {p.has_receipt && (
          <button className="inline-flex items-center gap-1 text-primary-text hover:underline" onClick={() => downloadFile(`/payments/${p.id}/receipt/`)}>
            <Paperclip size={12} /> Chek
          </button>
        )}
        {p.status === 'rejected' && p.reject_reason && <span className="text-danger-text">Sabab: {p.reject_reason}</span>}
      </div>
      {p.status === 'pending' && hasRole('rop') && (
        <div className="mt-2">
          {rejecting ? (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                review.mutate({ id: p.id, reason }, { onSuccess: () => setRejecting(false) })
              }}
            >
              <Input className="py-1 text-xs" required autoFocus placeholder="Rad etish sababi" value={reason} onChange={(e) => setReason(e.target.value)} />
              <Button variant="outline" className="px-2 py-1 text-xs text-danger-text" disabled={review.isPending}>Rad etish</Button>
              <Button type="button" variant="ghost" className="px-2 py-1 text-xs" onClick={() => setRejecting(false)}>Bekor</Button>
            </form>
          ) : (
            <div className="flex gap-2">
              <Button className="px-2 py-1 text-xs" disabled={review.isPending} onClick={() => review.mutate({ id: p.id })}>
                <Check size={13} /> Tasdiqlash
              </Button>
              <Button variant="outline" className="px-2 py-1 text-xs" onClick={() => setRejecting(true)}>
                <X size={13} /> Rad etish
              </Button>
            </div>
          )}
          {review.isError && <div className="mt-1"><ErrorBox error={review.error} /></div>}
        </div>
      )}
    </div>
  )
}
