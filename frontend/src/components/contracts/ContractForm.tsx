import { useState } from 'react'
import { useSaveContract, useTemplates } from '../../api/contracts'
import type { Contract, Sale } from '../../api/types'
import { moneyExact as money } from '../../lib/format'
import { todayYmd } from '../../lib/dates'
import { ErrorBox, Modal } from '../ui'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/native-select'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'

type Fields = {
  contract_date: string
  down_payment: string
  months: string
  first_due_date: string
  client_name: string
  client_passport: string
  client_passport_issued: string
  client_birth_date: string
  client_address: string
  template: string
  note: string
}

/** Shartnoma yaratish (sotuvdan) yoki loyihani tahrirlash. */
export function ContractForm({
  sale,
  contract,
  onClose,
  onSaved,
}: {
  sale?: Sale
  contract?: Contract
  onClose: () => void
  onSaved?: (c: Contract) => void
}) {
  const templates = useTemplates()
  const save = useSaveContract()
  const signed = contract && contract.status !== 'draft'
  const price = Number(contract?.price ?? sale?.price ?? 0)
  const currency = contract?.currency ?? sale?.currency
  const [f, setF] = useState<Fields>(() => ({
    contract_date: contract?.contract_date ?? todayYmd(),
    down_payment: contract?.down_payment ?? '',
    months: String(contract?.months ?? 12),
    first_due_date: contract?.first_due_date ?? '',
    client_name: contract?.client_name ?? sale?.lead_name ?? '',
    client_passport: contract?.client_passport ?? '',
    client_passport_issued: contract?.client_passport_issued ?? '',
    client_birth_date: contract?.client_birth_date ?? '',
    client_address: contract?.client_address ?? '',
    template: contract?.template ? String(contract.template) : '',
    note: contract?.note ?? '',
  }))
  const set = (k: keyof Fields) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }))

  const months = Number(f.months) || 0
  const rest = price - (Number(f.down_payment) || 0)
  const monthly = months > 0 && rest > 0 ? rest / months : 0

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    let body: Record<string, unknown>
    if (signed) body = { note: f.note }
    else {
      body = { ...f, months, template: f.template ? Number(f.template) : null }
      // Bo'sh sanalarni yubormaymiz — backend o'zi hisoblaydi.
      for (const k of ['first_due_date', 'client_birth_date'] as const) if (!f[k]) body[k] = null
      if (!contract) body.sale = sale!.id
    }
    save.mutate({ id: contract?.id, body }, { onSuccess: (c) => { onSaved?.(c); onClose() } })
  }

  const active = templates.data?.filter((t) => t.is_active) ?? []

  return (
    <Modal title={contract ? `Shartnoma ${contract.number}` : 'Yangi shartnoma'} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4 text-sm">
        <div className="rounded-lg bg-panel-2 p-4">
          <div className="text-muted">{contract?.apartment ?? (sale && (sale.apartment ? `${sale.apartment.building_name}, №${sale.apartment.number}` : sale.subject))}</div>
          <div className="font-semibold">Summa: {money(price, currency)}</div>
        </div>
        {signed ? (
          <p className="text-xs text-muted">Imzolangan shartnomada faqat izoh o'zgaradi.</p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <Label asChild><span className="mb-1.5">Mijoz F.I.Sh.</span></Label>
                <Input  required value={f.client_name} onChange={set('client_name')} />
              </label>
              <label className="block">
                <Label asChild><span className="mb-1.5">Shartnoma sanasi</span></Label>
                <Input type="date"  value={f.contract_date} onChange={set('contract_date')} />
              </label>
              <label className="block">
                <Label asChild><span className="mb-1.5">Pasport</span></Label>
                <Input  placeholder="AA1234567" value={f.client_passport} onChange={set('client_passport')} />
              </label>
              <label className="block">
                <Label asChild><span className="mb-1.5">Pasport kim tomonidan, qachon berilgan</span></Label>
                <Input  value={f.client_passport_issued} onChange={set('client_passport_issued')} />
              </label>
              <label className="block">
                <Label asChild><span className="mb-1.5">Tug'ilgan sana</span></Label>
                <Input type="date"  value={f.client_birth_date} onChange={set('client_birth_date')} />
              </label>
              <label className="block">
                <Label asChild><span className="mb-1.5">Manzil</span></Label>
                <Input  value={f.client_address} onChange={set('client_address')} />
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block">
                <Label asChild><span className="mb-1.5">Boshlang'ich to'lov</span></Label>
                <Input type="number" min={0} step="any"  required value={f.down_payment} onChange={set('down_payment')} />
              </label>
              <label className="block">
                <Label asChild><span className="mb-1.5">Muddat (oy)</span></Label>
                <Input type="number" min={0} max={120}  required value={f.months} onChange={set('months')} />
              </label>
              <label className="block">
                <Label asChild><span className="mb-1.5">Birinchi oylik to'lov</span></Label>
                <Input type="date"  value={f.first_due_date} onChange={set('first_due_date')} title="Bo'sh qolsa — shartnomadan 1 oy keyin" />
              </label>
            </div>
            <div className="text-xs text-muted">
              Qoldiq: <b>{money(Math.max(rest, 0), currency)}</b>
              {monthly > 0 && <> · oyiga taxminan <b>{money(monthly.toFixed(2), currency)}</b></>}
            </div>
            <label className="block">
              <Label asChild><span className="mb-1.5">Word shablon</span></Label>
              <NativeSelect  value={f.template} onChange={set('template')}>
                <option value="">— avtomatik (loyiha yoki namuna) —</option>
                {active.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </NativeSelect>
            </label>
          </>
        )}
        <label className="block">
          <Label asChild><span className="mb-1.5">Izoh</span></Label>
          <Textarea  rows={2} value={f.note} onChange={set('note')} />
        </label>
        {save.isError && <ErrorBox error={save.error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Bekor</Button>
          <Button  disabled={save.isPending}>Saqlash</Button>
        </div>
      </form>
    </Modal>
  )
}
