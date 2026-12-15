import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { moved, useConfigList, useConfigMutations } from '../../api/config'
import type { Product } from '../../api/types'
import { Empty, ErrorBox, Skeleton } from '../../components/ui'
import { useConfirm } from '../../components/confirmContext'
import { MoneyInput } from '../../components/MaskedInputs'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'

type Currency = 'USD' | 'UZS'
const PATH = '/config/products/'

/** Mahsulot va xizmatlar (kurs, tarif, tovar): kvartirasiz sotuv shu ro'yxatdan tanlanadi. Narx — prays. */
export function ProductsTab() {
  const confirm = useConfirm()
  const [showInactive, setShowInactive] = useState(false)
  const list = useConfigList<Product>(PATH, { include_inactive: showInactive ? 1 : undefined })
  const m = useConfigMutations<Product>(PATH)
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [currency, setCurrency] = useState<Currency>('UZS')
  const err = m.create.error ?? m.update.error ?? m.remove.error ?? m.reorder.error

  function add(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    m.create.mutate({ name: name.trim(), price: price || '0', currency }, { onSuccess: () => { setName(''); setPrice('') } })
  }

  const items = [...(list.data ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const activeIds = items.filter((i) => i.is_active !== false).map((i) => i.id)

  return (
    <div className="max-w-3xl space-y-4">
      <p className="text-sm text-muted">
        Sotiladigan narsalar: kurslar, tariflar, xizmatlar yoki tovarlar. Lid kartasidagi «Sotuv» bo'limida tanlanadi,
        narx shu yerdagi praysdan olinadi. Narx 0 bo'lsa, har sotuvda qo'lda kiritiladi.
      </p>
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <Input className="min-w-48 flex-1" placeholder="Masalan: IELTS 3 oy" value={name} onChange={(e) => setName(e.target.value)} aria-label="Mahsulot nomi" />
        <MoneyInput className="w-36" placeholder="Narxi" value={price} onChange={setPrice} aria-label="Narxi" />
        <NativeSelect className="w-24" value={currency} onChange={(e) => setCurrency(e.target.value as Currency)} aria-label="Valyuta">
          <option value="UZS">UZS</option>
          <option value="USD">USD</option>
        </NativeSelect>
        <Button className="shrink-0" disabled={!name.trim() || m.create.isPending}><Plus size={16} /> Qo'shish</Button>
      </form>
      {err && <ErrorBox error={err} />}
      {list.isPending ? (
        <Skeleton lines={4} />
      ) : (
        <Card className="divide-y divide-line">
          {items.map((it) => {
            const off = it.is_active === false
            return (
              <div key={it.id} className={`flex flex-wrap items-center gap-2 px-4 py-2 ${off ? 'opacity-50' : ''}`}>
                <Input
                  className="min-w-40 flex-1 border-transparent bg-transparent py-1 hover:border-line"
                  defaultValue={it.name}
                  onBlur={(e) => e.target.value.trim() && e.target.value !== it.name && m.update.mutate({ id: it.id, body: { name: e.target.value.trim() } })}
                  aria-label="Nomi"
                />
                <PriceCell product={it} onSave={(p) => m.update.mutate({ id: it.id, body: { price: p } })} />
                <NativeSelect
                  className="w-24"
                  value={it.currency}
                  onChange={(e) => m.update.mutate({ id: it.id, body: { currency: e.target.value } })}
                  aria-label={`Valyuta: ${it.name}`}
                >
                  <option value="UZS">UZS</option>
                  <option value="USD">USD</option>
                </NativeSelect>
                <div className="flex shrink-0 items-center">
                {off ? (
                  <Button variant="ghost" size="icon-sm" aria-label={`Tiklash: ${it.name}`} onClick={() => m.update.mutate({ id: it.id, body: { is_active: true } })}><RotateCcw /></Button>
                ) : (
                  <>
                    <Button variant="ghost" size="icon-sm" aria-label="Yuqoriga" onClick={() => { const ids = moved(activeIds, it.id, -1); if (ids) m.reorder.mutate({ ids }) }}><ArrowUp /></Button>
                    <Button variant="ghost" size="icon-sm" aria-label="Pastga" onClick={() => { const ids = moved(activeIds, it.id, 1); if (ids) m.reorder.mutate({ ids }) }}><ArrowDown /></Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-danger-text"
                      aria-label={`O'chirish: ${it.name}`}
                      onClick={async () => (await confirm({ title: `«${it.name}» o'chirilsinmi?`, message: "Yangi sotuvlarda tanlanmaydi. Oldingi sotuv va shartnomalar o'zgarmaydi, «Tiklash» bilan qaytariladi.", confirmLabel: "O'chirish", danger: true })) && m.remove.mutate(it.id)}
                    >
                      <Trash2 />
                    </Button>
                  </>
                )}
                </div>
              </div>
            )
          })}
          {!items.length && <Empty>Hali mahsulot yo'q. Yuqoridan birinchi kurs yoki xizmatni qo'shing.</Empty>}
        </Card>
      )}
      <label className="flex items-center gap-2 text-xs text-muted">
        <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> O'chirilganlarni ham ko'rsatish
      </label>
    </div>
  )
}

/** Narx: yozib bo'lgach (fokus ketganda) saqlanadi. */
function PriceCell({ product, onSave }: { product: Product; onSave: (price: string) => void }) {
  const initial = String(Number(product.price ?? 0))
  const [value, setValue] = useState(initial)
  return (
    <MoneyInput
      className="w-36"
      value={value}
      onChange={setValue}
      onBlur={() => value !== initial && onSave(value || '0')}
      aria-label={`Narxi: ${product.name}`}
    />
  )
}
