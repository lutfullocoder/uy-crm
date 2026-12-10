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
  const pendingCancel = !!deal.cancel_requested_at && deal.status === 'active'

  function cancel(e: FormEvent) {
    e.preventDefault()
    act.mutate(
      { kind, id: deal.id, action: 'cancel', body: { reason, refund_amount: refund || null } },
      { onSuccess: () => setCancelOpen(false) },
    )
  }

  if (deal.status !== 'active' || !canSell) return null
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {pendingCancel ? (
        isRop ? (
          <>
            <Button className="px-2 py-1 text-xs" disabled={act.isPending} onClick={() => act.mutate({ kind, id: deal.id, action: 'approve-cancel' })}>
              Bekor qilishni tasdiqlash
            </Button>
            <Button variant="outline" className="px-2 py-1 text-xs" disabled={act.isPending} onClick={() => act.mutate({ kind, id: deal.id, action: 'reject-cancel' })}>
              Rad etish
            </Button>
          </>
        ) : (
          <span className="text-xs text-warning-text">Bekor qilish ROP tasdig'ini kutmoqda</span>
        )
      ) : (
        <>
          {kind === 'bookings' && (
            <Button
 variant="outline" className="px-2 py-1 text-xs"
              disabled={act.isPending}
              onClick={() => {
                const days = prompt('Necha kunga uzaytirilsin?', '3')
                if (days && Number(days) > 0) act.mutate({ kind, id: deal.id, action: 'extend', body: { days: Number(days) } })
              }}
            >
              Uzaytirish
            </Button>
          )}
          <Button variant="outline" className="px-2 py-1 text-xs text-danger-text" onClick={() => setCancelOpen(true)}>
            Bekor qilish
          </Button>
        </>
      )}
      {act.isError && !cancelOpen && <div className="w-full"><ErrorBox error={act.error} /></div>}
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
