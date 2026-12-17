import { ArrowDown, ArrowUp, List, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { moved, useConfigList, useConfigMutations } from '../../api/config'
import { Empty, ErrorBox, Skeleton } from '../../components/ui'
import { useConfirm } from '../../components/confirmContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { ColorDot } from './common'

interface Item {
  id: number
  name: string
  color?: string
  order?: number
  is_active?: boolean
}

const DEFAULT_COLOR = '#635BDB'

/** Nom joyida tahrirlanadi: Enter yoki fokus ketganda saqlanadi, Esc — bekor. */
function NameInput({ item, disabled, onSave }: { item: Item; disabled: boolean; onSave: (name: string) => void }) {
  function commit(el: HTMLInputElement) {
    const v = el.value.trim()
    if (!v) el.value = item.name
    else if (v !== item.name) onSave(v)
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') e.currentTarget.blur()
    if (e.key === 'Escape') {
      e.currentTarget.value = item.name
      e.currentTarget.blur()
    }
  }
  return (
    <Input
      key={item.name}
      className="h-8 border-transparent bg-transparent px-2 shadow-none hover:border-line focus-visible:bg-panel disabled:opacity-100"
      defaultValue={item.name}
      disabled={disabled}
      onBlur={(e) => commit(e.currentTarget)}
      onKeyDown={onKey}
      aria-label="Nomi"
      title={disabled ? undefined : 'Bosib tahrirlang'}
    />
  )
}

/** Oddiy ro'yxat tahrirlovchisi: nom, rang, tartib, o'chirish/tiklash. Teglar, vazifa turlari, ma'lumotnomalar uchun. */
export function SimpleListTab({ path, extra = {}, withColor = true }: { path: string; extra?: Record<string, string>; withColor?: boolean }) {
  const confirm = useConfirm()
  const [showInactive, setShowInactive] = useState(false)
  const list = useConfigList<Item>(path, { ...extra, include_inactive: showInactive ? 1 : undefined })
  const m = useConfigMutations<Item>(path)
  const [name, setName] = useState('')
  const [color, setColor] = useState(DEFAULT_COLOR)
  const err = m.create.error ?? m.update.error ?? m.remove.error ?? m.reorder.error

  function add(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    m.create.mutate({ ...extra, name: name.trim(), ...(withColor ? { color } : {}) }, { onSuccess: () => setName('') })
  }

  const items = [...(list.data ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const activeIds = items.filter((i) => i.is_active !== false).map((i) => i.id)
  const reorder = (id: number, dir: -1 | 1) => {
    const ids = moved(activeIds, id, dir)
    if (ids) m.reorder.mutate({ ids })
  }
  const remove = async (it: Item) =>
    (await confirm({ title: `«${it.name}» o'chirilsinmi?`, message: "Ro'yxatdan yashiriladi, keyin «Tiklash» bilan qaytarish mumkin.", confirmLabel: "O'chirish", danger: true })) &&
    m.remove.mutate(it.id)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs text-muted tabular-nums">{list.data ? `${activeIds.length} ta` : ' '}</div>
        <label className="flex items-center gap-2 text-sm text-muted">
          <Switch size="sm" checked={showInactive} onCheckedChange={setShowInactive} />
          O'chirilganlar
        </label>
      </div>
      {err && <ErrorBox error={err} />}

      <Card className="overflow-hidden">
        {/* Qo'shish qatori — ro'yxatning o'zida, Enter bilan */}
        <form onSubmit={add} className="flex items-center gap-2 border-b border-line bg-panel-2/40 px-3 py-2">
          {withColor ? (
            <ColorDot value={color} onChange={setColor} label="Yangi band rangi" />
          ) : (
            <Plus size={16} className="mx-1.5 shrink-0 text-muted" aria-hidden />
          )}
          <Input
            className="h-8 border-transparent bg-transparent px-2 shadow-none focus-visible:bg-panel"
            placeholder="Yangi qo'shish…"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Yangi nom"
          />
          <Button size="sm" className="shrink-0" disabled={m.create.isPending || !name.trim()}>
            <Plus /> Qo'shish
          </Button>
        </form>

        {list.isPending ? (
          <div className="p-4"><Skeleton lines={4} /></div>
        ) : items.length ? (
          <ul className="divide-y divide-line-soft">
            {items.map((it) => {
              const off = it.is_active === false
              const pos = activeIds.indexOf(it.id)
              return (
                <li key={it.id} className={cn('group flex items-center gap-2 px-3 py-1.5 transition-colors hover:bg-panel-2/40', off && 'opacity-60')}>
                  {withColor && (
                    <ColorDot value={it.color || DEFAULT_COLOR} disabled={off} onChange={(c) => m.update.mutate({ id: it.id, body: { color: c } })} />
                  )}
                  <div className="min-w-0 flex-1">
                    <NameInput item={it} disabled={off} onSave={(v) => m.update.mutate({ id: it.id, body: { name: v } })} />
                  </div>
                  {off && <Badge variant="neutral">O'chirilgan</Badge>}
                  <div className="flex shrink-0 items-center gap-0.5 transition-opacity duration-150 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                    {off ? (
                      <Button variant="ghost" size="sm" onClick={() => m.update.mutate({ id: it.id, body: { is_active: true } })}>
                        <RotateCcw size={14} /> Tiklash
                      </Button>
                    ) : (
                      <>
                        <Button variant="ghost" size="icon-sm" aria-label="Yuqoriga" title="Yuqoriga" disabled={pos === 0 || m.reorder.isPending} onClick={() => reorder(it.id, -1)}><ArrowUp size={14} /></Button>
                        <Button variant="ghost" size="icon-sm" aria-label="Pastga" title="Pastga" disabled={pos === activeIds.length - 1 || m.reorder.isPending} onClick={() => reorder(it.id, 1)}><ArrowDown size={14} /></Button>
                        <Button variant="ghost" size="icon-sm" className="hover:bg-danger/12 hover:text-danger-text" aria-label="O'chirish" title="O'chirish" onClick={() => remove(it)}><Trash2 size={14} /></Button>
                      </>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <Empty icon={List} hint="Yuqoridagi qatorga nom yozib Enter bosing.">Hali hech narsa yo'q</Empty>
        )}
      </Card>
      <p className="text-xs text-muted">Nomni bosib o'zgartiring — Enter bilan saqlanadi, Esc bekor qiladi.{withColor && ' Rangni nuqtani bosib tanlang.'}</p>
    </div>
  )
}
