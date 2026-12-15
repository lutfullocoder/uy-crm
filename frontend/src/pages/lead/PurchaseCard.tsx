import { FilePlus2, ShoppingBag } from 'lucide-react'
import { useState } from 'react'
import { listOf } from '../../api/client'
import { useContracts } from '../../api/contracts'
import { useSales } from '../../api/deals'
import type { Sale } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { ContractDetail, ContractStatusBadge, PaidBar } from '../../components/contracts/ContractDetail'
import { ContractForm } from '../../components/contracts/ContractForm'
import { dateOnly, moneyExact as money } from '../../lib/format'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

/** "Sotib oldi": lidning shartnomalari va shartnomasi yo'q faol sotuvlar. */
export function PurchaseCard({ leadId, empty = false }: { leadId: number; empty?: boolean }) {
  const { hasRole } = useAuth()
  const seller = hasRole('rop', 'office_manager')
  const contracts = useContracts({ lead: leadId })
  const sales = useSales({ lead: leadId, status: 'active' })
  const [open, setOpen] = useState<number | null>(null)
  const [create, setCreate] = useState<Sale | null>(null)

  const list = listOf(contracts.data)
  const withContract = new Set(list.map((c) => c.sale))
  const pending = (sales.data ?? []).filter((s) => s.status === 'active' && !withContract.has(s.id))
  if (!list.length && !pending.length)
    return empty && contracts.data && sales.data ? <div className="text-sm text-muted">Shartnoma yo'q. Avval kvartira sotuvini rasmiylashtiring (Kvartira bo'limi).</div> : null

  return (
    <Card className="border-success/25 p-4">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-success-text">
        <ShoppingBag size={15} /> Sotib oldi
      </h3>
      <div className="space-y-2">
        {list.map((c) => {
          const t = c.totals
          return (
            <button key={c.id} className="block w-full rounded-lg border border-line p-2 text-left text-sm hover:bg-panel-2" onClick={() => setOpen(c.id)}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{c.number}</span>
                <ContractStatusBadge status={c.status} />
              </div>
              <div className="truncate text-xs text-muted">{c.apartment}</div>
              <div className="mt-1 flex justify-between text-xs">
                <span>To'langan <b>{money(t.paid, c.currency)}</b></span>
                <span>Qoldiq <b>{money(t.remaining, c.currency)}</b></span>
              </div>
              <div className="mt-2"><PaidBar c={c} /></div>
              {Number(t.overdue) > 0 && <div className="mt-1 text-xs font-medium text-danger-text">Muddati o'tgan: {money(t.overdue, c.currency)}</div>}
              {Number(t.overdue) === 0 && t.next_due_date && (
                <div className="mt-1 text-xs text-muted">Keyingi: {dateOnly(t.next_due_date)} — {money(t.next_due_amount, c.currency)}</div>
              )}
            </button>
          )
        })}
        {pending.map((s) => (
          <div key={s.id} className="rounded-lg border border-dashed border-line p-2 text-sm">
            <div className="font-medium">Sotuv · {s.apartment ? `№${s.apartment.number}` : s.subject} · {money(s.price, s.currency)}</div>
            <div className="text-xs text-muted">Shartnoma hali tuzilmagan</div>
            {seller && (
              <Button className="mt-2 px-2 py-1 text-xs" onClick={() => setCreate(s)}>
                <FilePlus2 size={13} /> Shartnoma tuzish
              </Button>
            )}
          </div>
        ))}
      </div>
      {open && <ContractDetail id={open} onClose={() => setOpen(null)} />}
      {create && <ContractForm sale={create} onClose={() => setCreate(null)} onSaved={(c) => setOpen(c.id)} />}
    </Card>
  )
}
