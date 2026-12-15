import { Checkbox } from '@/components/ui/checkbox'
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { moved, useConfigList, useConfigMutations } from '../../api/config'
import { Empty, ErrorBox, Skeleton } from '../../components/ui'
import { useConfirm } from '../../components/confirmContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

interface Item {
  id: number
  name: string
  color?: string
  order?: number
  is_active?: boolean
}

/** Oddiy ro'yxat tahrirlovchisi: nom, rang, tartib, o'chirish/tiklash. Teglar, vazifa turlari, ma'lumotnomalar uchun. */
export function SimpleListTab({ path, extra = {}, withColor = true }: { path: string; extra?: Record<string, string>; withColor?: boolean }) {
  const confirm = useConfirm()
  const [showInactive, setShowInactive] = useState(false)
  const list = useConfigList<Item>(path, { ...extra, include_inactive: showInactive ? 1 : undefined })
  const m = useConfigMutations<Item>(path)
  const [name, setName] = useState('')
  const [color, setColor] = useState('#4C8BF7')
  const err = m.create.error ?? m.update.error ?? m.remove.error ?? m.reorder.error

  function add(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    m.create.mutate({ ...extra, name: name.trim(), ...(withColor ? { color } : {}) }, { onSuccess: () => setName('') })
  }

  const items = [...(list.data ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const activeIds = items.filter((i) => i.is_active !== false).map((i) => i.id)

  return (
    <div className="space-y-4">
      <form onSubmit={add} className="flex gap-2">
        {withColor && <input type="color" className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-line bg-panel p-1" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Rang" />}
        <Input  placeholder="Yangi nom" value={name} onChange={(e) => setName(e.target.value)} />
        <Button className="shrink-0" disabled={m.create.isPending}><Plus size={16} /> Qo'shish</Button>
      </form>
      {err && <ErrorBox error={err} />}
      {list.isPending ? (
        <Skeleton lines={5} />
      ) : (
        <Card className="divide-y divide-line">
          {items.map((it) => {
            const off = it.is_active === false
            return (
              <div key={it.id} className={`flex items-center gap-2 px-4 py-2 ${off ? 'opacity-50' : ''}`}>
                {withColor && (
                  <input
                    type="color"
                    className="h-7 w-8 shrink-0 cursor-pointer rounded border border-line p-1"
                    value={it.color || '#cccccc'}
                    onChange={(e) => m.update.mutate({ id: it.id, body: { color: e.target.value } })}
                    aria-label="Rang"
                  />
                )}
                <Input
                  className="border-transparent bg-transparent py-1 hover:border-line"
                  defaultValue={it.name}
                  onBlur={(e) => e.target.value.trim() && e.target.value !== it.name && m.update.mutate({ id: it.id, body: { name: e.target.value.trim() } })}
                  aria-label="Nomi"
                />
                {off ? (
                  <Button variant="ghost" className="p-2" title="Tiklash" onClick={() => m.update.mutate({ id: it.id, body: { is_active: true } })}><RotateCcw size={14} /></Button>
                ) : (
                  <>
                    <Button variant="ghost" className="p-2" aria-label="Yuqoriga" onClick={() => { const ids = moved(activeIds, it.id, -1); if (ids) m.reorder.mutate({ ids }) }}><ArrowUp size={14} /></Button>
                    <Button variant="ghost" className="p-2" aria-label="Pastga" onClick={() => { const ids = moved(activeIds, it.id, 1); if (ids) m.reorder.mutate({ ids }) }}><ArrowDown size={14} /></Button>
                    <Button variant="ghost" className="p-2 text-danger-text" aria-label="O'chirish" onClick={async () => (await confirm({ title: `«${it.name}» o'chirilsinmi?`, message: "Ro'yxatdan yashiriladi, keyin «Tiklash» bilan qaytarish mumkin.", confirmLabel: "O'chirish", danger: true })) && m.remove.mutate(it.id)}><Trash2 size={14} /></Button>
                  </>
                )}
              </div>
            )
          })}
          {!items.length && <Empty>Bo'sh</Empty>}
        </Card>
      )}
      <label className="flex items-center gap-2 text-xs text-muted">
        <Checkbox checked={showInactive} onCheckedChange={(v) => setShowInactive(v === true)} /> O'chirilganlarni ham ko'rsatish
      </label>
    </div>
  )
}
