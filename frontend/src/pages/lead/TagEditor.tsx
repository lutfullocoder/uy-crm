import { X } from 'lucide-react'
import { useState } from 'react'
import { useConfigList } from '../../api/config'
import { useUpdateLead } from '../../api/queries'
import type { Lead, Tag } from '../../api/types'
import { ErrorBox } from '../../components/ui'

/** Teglar: "+ teg" — Enter qo'shadi (mavjud teglardan), × — olib tashlaydi. */
export function TagEditor({ lead }: { lead: Lead }) {
  const all = useConfigList<Tag>('/config/tags/')
  const update = useUpdateLead(lead.id)
  const [text, setText] = useState('')
  const [adding, setAdding] = useState(false)
  const ids = lead.tags.map((t) => t.id)
  const free = (all.data ?? []).filter((t) => !ids.includes(t.id) && t.is_active !== false)
  const save = (next: number[]) => update.mutate({ tags: next })

  function add() {
    const name = text.trim().toLowerCase()
    const tag = free.find((t) => t.name.toLowerCase() === name) ?? free.find((t) => t.name.toLowerCase().includes(name))
    if (!name || !tag) return
    save([...ids, tag.id])
    setText('')
  }

  return (
    <div className="py-2">
      <div className="mb-1 text-sm text-muted">Teglar</div>
      <div className="flex flex-wrap items-center gap-1">
        {lead.tags.map((t) => (
          <span key={t.id} className="inline-flex h-7 items-center gap-1 rounded-full bg-panel-2 pr-1 pl-2 text-xs">
            <span className="h-2 w-2 rounded-full" style={{ background: t.color || 'var(--color-neutral)' }} aria-hidden />
            {t.name}
            <button
              className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-line hover:text-text"
              onClick={() => save(ids.filter((i) => i !== t.id))}
              aria-label={`${t.name} tegini olib tashlash`}
            >
              <X size={12} />
            </button>
          </span>
        ))}
        {adding ? (
          <>
            <input
              className="input h-7 w-36 rounded-full text-xs"
              list={`tags-${lead.id}`}
              autoFocus
              placeholder="Teg nomi"
              aria-label="Teg qo'shish"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); add() }
                if (e.key === 'Escape') { setAdding(false); setText('') }
              }}
              onBlur={() => { if (!text) setAdding(false) }}
            />
            <datalist id={`tags-${lead.id}`}>
              {free.map((t) => (
                <option key={t.id} value={t.name} />
              ))}
            </datalist>
          </>
        ) : (
          <button className="h-7 rounded-full border border-dashed border-line px-2 text-xs text-muted hover:text-text" onClick={() => setAdding(true)}>
            + teg
          </button>
        )}
      </div>
      {update.isError && <div className="mt-1"><ErrorBox error={update.error} /></div>}
    </div>
  )
}
