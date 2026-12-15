import { useState, type FormEvent } from 'react'
import { useCreateDeal, useProducts } from '../api/deals'
import { fieldErrors } from '../api/client'
import { money } from '../lib/format'
import { fieldA11y } from '../lib/field'
import { Field } from './Field'
import { MoneyInput } from './MaskedInputs'
import { ErrorBox, Modal } from './ui'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'

/** Kvartirasiz sotuv: mahsulot yoki xizmat (kurs, tarif, tovar). Narx — mahsulot narxi, chegirma bilan o'zgartiriladi. */
export function ProductSaleDialog({ leadId, onClose }: { leadId: number; onClose: () => void }) {
  const products = useProducts()
  const create = useCreateDeal('sales')
  const [productId, setProductId] = useState('')
  const [price, setPrice] = useState('')
  const product = products.data?.find((p) => String(p.id) === productId)
  const errors = fieldErrors(create.error)
  const discount = product && Number(product.price) > 0 && price && Number(price) < Number(product.price)
    ? Math.round((1 - Number(price) / Number(product.price)) * 10000) / 100
    : 0

  function pick(id: string) {
    setProductId(id)
    const p = products.data?.find((x) => String(x.id) === id)
    setPrice(p && Number(p.price) > 0 ? String(Number(p.price)) : '')
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!product) return
    create.mutate({ lead: leadId, product: product.id, ...(price ? { price } : {}) }, { onSuccess: onClose })
  }

  return (
    <Modal title="Mahsulot sotish" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {products.data && !products.data.length ? (
          <p className="text-sm text-muted">
            Mahsulotlar ro'yxati bo'sh. ROP uni Sozlamalar → Mahsulotlar bo'limida to'ldiradi.
          </p>
        ) : (
          <>
            <Field id="sale-product" label="Mahsulot yoki xizmat" required error={errors.product}>
              <NativeSelect
                {...fieldA11y('sale-product', errors.product, true)}
                className="w-full"
                value={productId}
                onChange={(e) => pick(e.target.value)}
                required
              >
                <option value="">Tanlang…</option>
                {products.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}{Number(p.price) > 0 ? ` — ${money(p.price, p.currency)}` : ''}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field
              id="sale-price"
              label={`Sotuv narxi${product ? ` (${product.currency})` : ''}`}
              required
              error={errors.price}
              hint={discount > 0 ? `Chegirma ${discount}%. Sozlamalardagi limitdan oshsa, faqat ROP sotadi.` : undefined}
            >
              <MoneyInput {...fieldA11y('sale-price', errors.price, true)} value={price} onChange={setPrice} required />
            </Field>
          </>
        )}
        {create.isError && !Object.keys(errors).length && <ErrorBox error={create.error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Bekor qilish</Button>
          <Button type="submit" disabled={!product || !price || create.isPending}>Sotuvni yozish</Button>
        </div>
      </form>
    </Modal>
  )
}
