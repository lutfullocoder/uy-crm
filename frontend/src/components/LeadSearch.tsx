import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLeadList } from '../api/queries'
import type { Lead } from '../api/types'
import { phone } from '../lib/format'
import { Input } from '@/components/ui/input'

/** Lidni ism yoki telefon bo'yicha topib tanlash. */
export function LeadSearch({ value, onChange }: { value: Lead | null; onChange: (l: Lead | null) => void }) {
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300)
    return () => clearTimeout(t)
  }, [text])
  const res = useLeadList({ q: q || undefined, state: ['new', 'in_work', 'stale', 'returned'] }, 1)

  if (value)
    return (
      <div className="flex items-center justify-between rounded-lg bg-accent-subtle/60 px-4 py-2 text-sm">
        <span>
          <b>{value.contact.full_name || 'Nomsiz'}</b> · {phone(value.contact.phones[0])} · {value.stage.name}
        </span>
        <button type="button" className="text-xs text-primary-text" onClick={() => onChange(null)}>O'zgartirish</button>
      </div>
    )
  return (
    <div>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <Input className="pl-9" placeholder="Lid: ism yoki telefon" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
      </div>
      <div className="mt-1 max-h-48 divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {res.data?.results.slice(0, 20).map((l) => (
          <button type="button" key={l.id} onClick={() => onChange(l)} className="block w-full px-4 py-2 text-left text-sm hover:bg-panel-2">
            <span className="font-medium">{l.contact.full_name || 'Nomsiz'}</span>{' '}
            <span className="text-muted">{phone(l.contact.phones[0])} · {l.stage.name}</span>
          </button>
        ))}
        {res.data && !res.data.results.length && <div className="px-4 py-2 text-xs text-muted">Topilmadi</div>}
      </div>
    </div>
  )
}
