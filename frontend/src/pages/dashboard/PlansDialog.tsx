import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useDeletePlan, usePlans, useSavePlan, useUsers } from '../../api/queries'
import type { SalesPlan } from '../../api/types'
import { Empty, ErrorBox, Modal } from '../../components/ui'
import { money } from '../../lib/format'
import { useConfirm } from '../../components/confirmContext'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'

function thisMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Oylik sotuv rejalari (ROP): umumiy (xodimsiz) yoki xodim bo'yicha. */
export function PlansDialog({ onClose }: { onClose: () => void }) {
  const confirm = useConfirm()
  const [month, setMonth] = useState(thisMonth())
  const monthDate = `${month}-01`
  const plans = usePlans(monthDate)
  const users = useUsers(true)
  const save = useSavePlan()
  const del = useDeletePlan()
  const [editing, setEditing] = useState<Partial<SalesPlan> | null>(null)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!editing) return
    save.mutate(
      {
        id: editing.id,
        body: {
          month: monthDate,
          user: editing.user ?? null,
          meetings: Number(editing.meetings ?? 0),
          sales: Number(editing.sales ?? 0),
          revenue: String(editing.revenue ?? '0'),
          currency: editing.currency ?? 'USD',
        },
      },
      { onSuccess: () => setEditing(null) },
    )
  }

  return (
    <Modal title="Oylik reja" onClose={onClose}>
      <div className="mb-4 flex items-center gap-2">
        <Input type="month" className="w-auto" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Oy" />
        <Button className="ml-auto" onClick={() => setEditing({ currency: 'USD' })}>
          <Plus size={16} /> Reja
        </Button>
      </div>

      {editing && (
        <form onSubmit={submit} className="mb-4 space-y-2 rounded-lg bg-panel-2 p-4">
          <NativeSelect
            
            value={editing.user ?? ''}
            onChange={(e) => setEditing({ ...editing, user: e.target.value ? Number(e.target.value) : null })}
            aria-label="Xodim"
          >
            <option value="">Butun bo'lim</option>
            {users.data?.results.filter((u) => u.role !== 'rop').map((u) => (
              <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
            ))}
          </NativeSelect>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-muted">
              Uchrashuvlar
              <Input className="mt-1" type="number" min={0} value={editing.meetings ?? ''} onChange={(e) => setEditing({ ...editing, meetings: Number(e.target.value) })} />
            </label>
            <label className="text-xs text-muted">
              Sotuvlar
              <Input className="mt-1" type="number" min={0} value={editing.sales ?? ''} onChange={(e) => setEditing({ ...editing, sales: Number(e.target.value) })} />
            </label>
            <label className="text-xs text-muted">
              Tushum
              <Input className="mt-1" inputMode="decimal" value={editing.revenue ?? ''} onChange={(e) => setEditing({ ...editing, revenue: e.target.value })} />
            </label>
            <label className="text-xs text-muted">
              Valyuta
              <NativeSelect className="mt-1" value={editing.currency ?? 'USD'} onChange={(e) => setEditing({ ...editing, currency: e.target.value as 'USD' | 'UZS' })}>
                <option value="USD">USD</option>
                <option value="UZS">UZS</option>
              </NativeSelect>
            </label>
          </div>
          {save.isError && <ErrorBox error={save.error} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Bekor</Button>
            <Button  disabled={save.isPending}>Saqlash</Button>
          </div>
        </form>
      )}

      <div className="divide-y divide-line">
        {plans.data?.map((p) => (
          <div key={p.id} className="flex items-center gap-2 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <div className="font-medium">{p.user ? p.user_name : "Butun bo'lim"}</div>
              <div className="text-xs text-muted">
                Uchrashuv {p.meetings} · sotuv {p.sales} · {money(p.revenue, p.currency)}
              </div>
            </div>
            <Button variant="ghost" className="p-2" onClick={() => setEditing(p)} aria-label="Tahrirlash"><Pencil size={14} /></Button>
            <Button
 variant="ghost" className="p-2 text-danger-text"
              onClick={async () => (await confirm({ title: "Reja o'chirilsinmi?", message: "Shu oy uchun reja o'chadi, dashboardda reja/fakt ko'rinmaydi.", confirmLabel: "O'chirish", danger: true })) && del.mutate(p.id)}
              aria-label="O'chirish"
            >
              <Trash2 size={14} />
            </Button>
          </div>
        ))}
        {plans.data && !plans.data.length && <Empty hint="Yuqoridagi formada xodim va maqsadni kiriting.">Bu oy uchun reja yo'q</Empty>}
      </div>
      {del.isError && <ErrorBox error={del.error} />}
    </Modal>
  )
}
