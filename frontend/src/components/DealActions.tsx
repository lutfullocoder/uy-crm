import { useState, type FormEvent } from 'react'
import { useDealAction, type DealKind } from '../api/deals'
import type { Booking, Sale } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { ErrorBox, Modal } from './ui'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'

/** Bron/sotuv uchun amallar: uzaytirish, bekor qilish (so'rov), ROP tasdig'i. */
export function DealActions({ kind, deal }: { kind: DealKind; deal: Booking | Sale }) {
  const { hasRole } = useAuth()
  const isRop = hasRole('rop')
  const canSell = hasRole('rop', 'office_manager')
  const act = useDealAction()
  const [cancelOpen, setCancelOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [refund, setRefund] = useState('')
  const [extendOpen, setExtendOpen] = useState(false)
  const [days, setDays] = useState('3')
  const pendingCancel = !!deal.cancel_requested_at && deal.status === 'active'

  function cancel(e: FormEvent) {
    e.preventDefault()
    act.mutate(
      { kind, id: deal.id, action: 'cancel', body: { reason, refund_amount: refund || null } },
      { onSuccess: () => setCancelOpen(false) },
    )
  }

  function extend(e: FormEvent) {
    e.preventDefault()
    const n = Number(days)
    if (!(n > 0)) return
    act.mutate({ kind, id: deal.id, action: 'extend', body: { days: n } }, { onSuccess: () => setExtendOpen(false) })
  }

  if (deal.status !== 'active' || !canSell) return null
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {pendingCancel ? (
        isRop ? (
          <>
            <Button size="sm" disabled={act.isPending} onClick={() => act.mutate({ kind, id: deal.id, action: 'approve-cancel' })}>
              Bekor qilishni tasdiqlash
            </Button>
            <Button variant="outline" size="sm" disabled={act.isPending} onClick={() => act.mutate({ kind, id: deal.id, action: 'reject-cancel' })}>
              Rad etish
            </Button>
          </>
        ) : (
          <span className="text-xs text-warning-text">Bekor qilish ROP tasdig'ini kutmoqda</span>
        )
      ) : (
        <>
          {kind === 'bookings' && (
            <Button variant="outline" size="sm" disabled={act.isPending} onClick={() => setExtendOpen(true)}>
              Uzaytirish
            </Button>
          )}
          <Button variant="outline" size="sm" className="text-danger-text" onClick={() => setCancelOpen(true)}>
            Bekor qilish
          </Button>
        </>
      )}
      {extendOpen && (
        <Modal title="Bronni uzaytirish" onClose={() => setExtendOpen(false)}>
          <form onSubmit={extend} className="space-y-4">
            <div>
              <Label className="mb-1.5" htmlFor="ext-days">Necha kunga *</Label>
              <Input id="ext-days" type="number" min={1} step={1} inputMode="numeric" required autoFocus value={days} onChange={(e) => setDays(e.target.value)} />
            </div>
            {act.isError && <ErrorBox error={act.error} />}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setExtendOpen(false)}>Yopish</Button>
              <Button type="submit" disabled={act.isPending || !(Number(days) > 0)}>Uzaytirish</Button>
            </div>
          </form>
        </Modal>
      )}
      {act.isError && !cancelOpen && !extendOpen && <div className="w-full"><ErrorBox error={act.error} /></div>}
      {cancelOpen && (
        <Modal title={kind === 'bookings' ? 'Bronni bekor qilish' : 'Sotuvni bekor qilish'} onClose={() => setCancelOpen(false)}>
          <form onSubmit={cancel} className="space-y-4">
            {!isRop && <p className="text-xs text-muted">So'rov ROP'ga yuboriladi, u tasdiqlagach bekor bo'ladi.</p>}
            <div>
              <Label className="mb-1.5" htmlFor="cn-reason">Sabab *</Label>
              <Textarea id="cn-reason" className="min-h-16" value={reason} onChange={(e) => setReason(e.target.value)} required />
            </div>
            <div>
              <Label className="mb-1.5" htmlFor="cn-refund">Qaytariladigan summa</Label>
              <Input id="cn-refund"  inputMode="decimal" value={refund} onChange={(e) => setRefund(e.target.value)} />
            </div>
            {act.isError && <ErrorBox error={act.error} />}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setCancelOpen(false)}>Yopish</Button>
              <Button variant="destructive" disabled={act.isPending}>Bekor qilish</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
