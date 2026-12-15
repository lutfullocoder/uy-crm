import { useState, type FormEvent } from 'react'
import { useCreateDeal } from '../api/deals'
import { fieldErrors } from '../api/client'
import { fieldA11y } from '../lib/field'
import { Field } from './Field'
import { MoneyInput } from './MaskedInputs'
import { ErrorBox, Modal } from './ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'

/** Kvartirasiz sotuv: nima sotilgani (kurs, xizmat, tovar) va summa qo'lda yoziladi. Katalog yo'q (B11). */
export function FreeSaleDialog({ leadId, onClose }: { leadId: number; onClose: () => void }) {
  const create = useCreateDeal('sales')
  const [title, setTitle] = useState('')
  const [price, setPrice] = useState('')
  const [currency, setCurrency] = useState<'UZS' | 'USD'>('UZS')
  const errors = fieldErrors(create.error)

  function submit(e: FormEvent) {
    e.preventDefault()
    create.mutate({ lead: leadId, title: title.trim(), price, currency }, { onSuccess: onClose })
  }

  return (
    <Modal title="Sotuvni yozish" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field id="sale-title" label="Nima sotildi" required error={errors.title} hint="Masalan: IELTS 3 oy, guruh 14:00">
          <Input
            {...fieldA11y('sale-title', errors.title, true)}
            value={title}
            maxLength={160}
            onChange={(e) => setTitle(e.target.value)}
            required
            autoFocus
          />
        </Field>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Field id="sale-price" label="Summa" required error={errors.price}>
            <MoneyInput {...fieldA11y('sale-price', errors.price, true)} value={price} onChange={setPrice} required />
          </Field>
          <Field id="sale-currency" label="Valyuta">
            <NativeSelect id="sale-currency" value={currency} onChange={(e) => setCurrency(e.target.value as 'UZS' | 'USD')}>
              <option value="UZS">so'm</option>
              <option value="USD">$</option>
            </NativeSelect>
          </Field>
        </div>
        <p className="text-xs text-muted">Bo'lib to'lasa, sotuvdan keyin «To'lov» bo'limida shartnoma tuzing.</p>
        {create.isError && !Object.keys(errors).length && <ErrorBox error={create.error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Bekor qilish</Button>
          <Button type="submit" disabled={!title.trim() || !price || create.isPending}>Sotuvni yozish</Button>
        </div>
      </form>
    </Modal>
  )
}
