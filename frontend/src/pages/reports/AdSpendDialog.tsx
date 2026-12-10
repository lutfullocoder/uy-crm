import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useSources } from '../../api/queries'
import { useAdSpend, useDeleteAdSpend, useSaveAdSpend } from '../../api/reports'
import type { AdSpend } from '../../api/types'
import { useConfirm } from '../../components/confirmContext'
import { Empty, ErrorBox, Modal, Skeleton } from '../../components/ui'
import { money } from '../../lib/format'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'

function thisMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Oylik reklama xarajati (ROP): manba, ixtiyoriy kampaniya, summa. Lid narxi shundan hisoblanadi. */
export function AdSpendDialog({ onClose }: { onClose: () => void }) {
  const confirm = useConfirm()
  const [month, setMonth] = useState(thisMonth())
  const monthDate = `${month}-01`
  const list = useAdSpend(monthDate)
  const sources = useSources()
  const save = useSaveAdSpend()
  const del = useDeleteAdSpend()
  const [editing, setEditing] = useState<Partial<AdSpend> | null>(null)
  const activeSources = sources.data?.filter((s) => s.is_active !== false) ?? []

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!editing?.source) return
    save.mutate(
      {
        id: editing.id,
        body: {
          month: monthDate,
          source: editing.source,
          campaign: editing.campaign ?? '',
          amount: String(editing.amount ?? '0').replace(/\s/g, '').replace(',', '.'),
          currency: editing.currency ?? 'UZS',
          note: editing.note ?? '',
        },
      },
      { onSuccess: () => setEditing(null) },
    )
  }

  return (
    <Modal title="Reklama xarajati" onClose={onClose}>
      <div className="mb-4 flex items-center gap-2">
        <Input type="month" className="w-auto" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Oy" />
        <Button className="ml-auto" onClick={() => setEditing({ currency: 'UZS', source: activeSources[0]?.id })}>
          <Plus size={16} /> Xarajat
        </Button>
      </div>

      {editing && (
        <form onSubmit={submit} className="mb-4 space-y-2 rounded-lg bg-panel-2 p-4">
          <label className="block text-xs text-muted">
            Manba <span className="text-danger-text" aria-hidden="true">*</span>
            <NativeSelect className="mt-1" required value={editing.source ?? ''} onChange={(e) => setEditing({ ...editing, source: Number(e.target.value) })}>
              <option value="" disabled>Tanlang</option>
              {activeSources.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </NativeSelect>
          </label>
          <label className="block text-xs text-muted">
            Kampaniya (ixtiyoriy)
            <Input className="mt-1" value={editing.campaign ?? ''} onChange={(e) => setEditing({ ...editing, campaign: e.target.value })} placeholder="Lid kartasidagi nom bilan bir xil" />
          </label>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <label className="text-xs text-muted">
              Summa <span className="text-danger-text" aria-hidden="true">*</span>
              <Input className="mt-1" inputMode="decimal" required value={editing.amount ?? ''} onChange={(e) => setEditing({ ...editing, amount: e.target.value })} />
            </label>
            <label className="text-xs text-muted">
              Valyuta
              <NativeSelect className="mt-1" value={editing.currency ?? 'UZS'} onChange={(e) => setEditing({ ...editing, currency: e.target.value as 'USD' | 'UZS' })}>
                <option value="UZS">UZS</option>
                <option value="USD">USD</option>
              </NativeSelect>
            </label>
          </div>
          <label className="block text-xs text-muted">
            Izoh
            <Input className="mt-1" value={editing.note ?? ''} onChange={(e) => setEditing({ ...editing, note: e.target.value })} />
          </label>
          {save.isError && <ErrorBox error={save.error} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Bekor</Button>
            <Button  disabled={save.isPending}>Saqlash</Button>
          </div>
        </form>
      )}

      {list.isPending ? (
        <Skeleton lines={3} />
      ) : list.isError ? (
        <ErrorBox error={list.error} onRetry={() => list.refetch()} />
      ) : (
        <div className="divide-y divide-line">
          {list.data?.map((s) => (
            <div key={s.id} className="flex items-center gap-2 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">
                  {s.source_name}
                  {s.campaign && <span className="font-normal text-muted"> · {s.campaign}</span>}
                </div>
                <div className="truncate text-xs text-muted">{money(s.amount, s.currency)}{s.note && ` · ${s.note}`}</div>
              </div>
              <Button variant="ghost" className="size-10 shrink-0 p-0" onClick={() => setEditing(s)} aria-label={`Tahrirlash: ${s.source_name}${s.campaign ? `, ${s.campaign}` : ''}`}><Pencil size={16} /></Button>
              <Button
 variant="ghost" className="size-10 shrink-0 p-0 text-danger-text"
                onClick={async () => (await confirm({ title: "Xarajat o'chirilsinmi?", message: 'Lid narxi shu xarajatsiz qayta hisoblanadi.', confirmLabel: "O'chirish", danger: true })) && del.mutate(s.id)}
                aria-label={`O'chirish: ${s.source_name}${s.campaign ? `, ${s.campaign}` : ''}`}
              >
                <Trash2 size={16} />
              </Button>
            </div>
          ))}
          {list.data && !list.data.length && <Empty hint="Manba bo'yicha oylik summani kiriting — lid narxi shundan hisoblanadi.">Bu oy uchun xarajat yo'q</Empty>}
        </div>
      )}
      {del.isError && <ErrorBox error={del.error} />}
    </Modal>
  )
}
