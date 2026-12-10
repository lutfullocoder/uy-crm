import { useState, type FormEvent } from 'react'
import { useCreateDeal, type DealKind } from '../api/deals'
import type { ChessUnit, Lead } from '../api/types'
import { LeadSearch } from './LeadSearch'
import { ApartmentPicker } from './ApartmentPicker'
import { InstallmentTable } from './InstallmentTable'
import { ErrorBox, Modal } from './ui'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'

/** Lid uchun bron yoki sotuv: kvartira shaxmatkadan tanlanadi. */
export function DealDialog({
  kind,
  leadId,
  initialUnit = null,
  onClose,
}: {
  kind: DealKind
  /** Berilmasa — oynada lid qidirib tanlanadi (shaxmatkadan bron qilganda). */
  leadId?: number
  initialUnit?: ChessUnit | null
  onClose: () => void
}) {
  const create = useCreateDeal(kind)
  const [unit, setUnit] = useState<ChessUnit | null>(initialUnit)
  const [lead, setLead] = useState<Lead | null>(null)
  const lid = leadId ?? lead?.id
  const [amount, setAmount] = useState('')
  const [days, setDays] = useState('')
  const [price, setPrice] = useState(initialUnit ? String(Number(initialUnit.total_price)) : '')
  const isSale = kind === 'sales'

  function pick(u: ChessUnit) {
    setUnit(u)
    if (isSale) setPrice(String(Number(u.total_price)))
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!unit || !lid) return
    const body = isSale
      ? { lead: lid, apartment: unit.id, price }
      : { lead: lid, apartment: unit.id, amount, ...(days ? { days: Number(days) } : {}) }
    create.mutate(body, { onSuccess: onClose })
  }

  return (
    <Modal title={isSale ? 'Sotuv' : 'Bron qilish'} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        {!leadId && <LeadSearch value={lead} onChange={setLead} />}
        {initialUnit ? (
          <div className="rounded-lg bg-panel-2 px-4 py-2 text-sm">
            Kvartira <b>№{initialUnit.number}</b> · {initialUnit.rooms} xona · {initialUnit.area} m²
          </div>
        ) : (
          <ApartmentPicker value={unit} onChange={pick} allow={isSale ? ['available', 'booked'] : ['available']} />
        )}
        {isSale ? (
          <div>
            <Label className="mb-1.5" htmlFor="deal-price">Sotuv narxi *</Label>
            <Input id="deal-price"  inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} required />
            <p className="mt-1 text-xs text-muted">Chegirma sozlamalardagi maksimal foizdan oshmasligi kerak.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="mb-1.5" htmlFor="deal-amount">Bron summasi *</Label>
              <Input id="deal-amount"  inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </div>
            <div>
              <Label className="mb-1.5" htmlFor="deal-days">Muddat (kun)</Label>
              <Input id="deal-days"  type="number" min={1} max={90} placeholder="standart" value={days} onChange={(e) => setDays(e.target.value)} />
            </div>
          </div>
        )}
        {unit && isSale && (
          <details className="rounded-lg border border-line p-2 text-sm">
            <summary className="cursor-pointer text-xs font-medium text-muted">Bo'lib to'lash hisob-kitobi</summary>
            <div className="mt-2">
              <InstallmentTable apartmentId={unit.id} currency={unit.currency} />
            </div>
          </details>
        )}
        {create.isError && <ErrorBox error={create.error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Bekor qilish</Button>
          <Button  disabled={!unit || !lid || create.isPending}>
            {create.isPending ? 'Saqlanmoqda…' : isSale ? 'Sotish' : 'Bron qilish'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
