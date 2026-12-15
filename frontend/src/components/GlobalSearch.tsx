import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Search, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api/client'
import type { ContactList, Lead, Paginated } from '../api/types'
import { phone } from '../lib/format'
import { Avatar, Spinner, StageBadge } from './ui'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface Hit {
  key: string
  href: string
  title: string
  sub: string
  lead?: Lead
  seed: number
}

/** Lid va mijozlar bo'yicha qidiruv (mavjud `/leads/?q=` va `/contacts/?search=`), natijalar ko'rinish doirasi serverda. */
function useHits(q: string) {
  const enabled = q.length >= 2
  const leads = useQuery({
    queryKey: ['global-search', 'leads', q],
    queryFn: () => api<Paginated<Lead>>('/leads/', { query: { q } }),
    enabled,
    placeholderData: keepPreviousData,
  })
  const contacts = useQuery({
    queryKey: ['global-search', 'contacts', q],
    queryFn: () => api<Paginated<ContactList>>('/contacts/', { query: { search: q } }),
    enabled,
    placeholderData: keepPreviousData,
  })
  const leadHits: Hit[] = (leads.data?.results ?? []).slice(0, 6).map((l) => ({
    key: `l${l.id}`,
    href: `/leads/${l.id}`,
    title: l.name || l.contact.full_name || 'Nomsiz mijoz',
    sub: phone(l.contact.phones[0]) || `#${l.id}`,
    lead: l,
    seed: l.contact.id,
  }))
  const seen = new Set((leads.data?.results ?? []).map((l) => l.contact.id))
  // Lidi allaqachon ro'yxatda bo'lgan kontakt takrorlanmaydi.
  const contactHits: Hit[] = (contacts.data?.results ?? [])
    .filter((c) => !seen.has(c.id) && c.leads[0])
    .slice(0, 4)
    .map((c) => ({
      key: `c${c.id}`,
      href: `/leads/${c.leads[0].id}`,
      title: c.full_name || 'Ismsiz',
      sub: c.phones.map(phone).join(' · '),
      seed: c.id,
    }))
  return {
    enabled,
    leadHits,
    contactHits,
    loading: enabled && (leads.isFetching || contacts.isFetching),
    error: leads.error || contacts.error,
  }
}

export function GlobalSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const nav = useNavigate()
  const { enabled, leadHits, contactHits, loading, error } = useHits(q)
  const all = [...leadHits, ...contactHits]

  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 250)
    return () => clearTimeout(t)
  }, [text])

  function go(h: Hit) {
    onOpenChange(false)
    setText('')
    nav(h.href)
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(all.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter' && all[active]) {
      e.preventDefault()
      go(all[active])
    }
  }

  const row = (h: Hit, i: number) => (
    <li key={h.key} role="option" aria-selected={i === active} id={`gs-${h.key}`}>
      <button
        type="button"
        tabIndex={-1}
        className={cn('flex w-full items-center gap-3 rounded-md px-3 py-2 text-left', i === active ? 'bg-panel-2' : 'hover:bg-panel-2/60')}
        onMouseMove={() => setActive(i)}
        onClick={() => go(h)}
      >
        <Avatar name={h.title} seed={h.seed} size={28} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{h.title}</span>
          <span className="block truncate text-xs text-muted tabular-nums">{h.sub}</span>
        </span>
        {h.lead && <StageBadge name={h.lead.stage.name} color={h.lead.stage.color} />}
      </button>
    </li>
  )

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v)
        if (!v) setText('')
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="top-4 translate-y-0 gap-0 overflow-hidden p-0 sm:top-[12vh] sm:max-w-xl"
        aria-describedby={undefined}
      >
        <DialogTitle className="sr-only">Qidiruv</DialogTitle>
        <div className="flex items-center gap-2 border-b border-line px-4">
          <Search size={16} className="shrink-0 text-muted" aria-hidden />
          <input
            autoFocus
            className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-faint md:text-sm"
            placeholder="Ism yoki telefon raqami"
            aria-label="Lid yoki mijoz qidirish"
            role="combobox"
            aria-expanded={all.length > 0}
            aria-controls="gs-list"
            aria-activedescendant={all[active] ? `gs-${all[active].key}` : undefined}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setActive(0)
            }}
            onKeyDown={onKey}
          />
          {loading && <Spinner className="h-4 w-4" />}
          <kbd className="hidden rounded border border-line px-1.5 text-xs text-muted sm:block">Esc</kbd>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {!enabled ? (
            <p className="px-3 py-6 text-center text-sm text-muted">Kamida 2 belgi yozing: ism yoki raqamning bir qismi.</p>
          ) : error ? (
            <p className="px-3 py-6 text-center text-sm text-danger-text" role="alert">{error instanceof Error ? error.message : 'Xatolik'}</p>
          ) : !all.length && !loading ? (
            <div className="flex flex-col items-center gap-2 px-3 py-6 text-center text-sm text-muted">
              <UserRound size={24} className="text-faint" aria-hidden />
              «{q}» bo'yicha hech narsa topilmadi.
              <Button variant="outline" size="sm" onClick={() => { onOpenChange(false); nav(`/leads?view=list&q=${encodeURIComponent(q)}`) }}>
                Lidlar ro'yxatida qidirish
              </Button>
            </div>
          ) : (
            <ul id="gs-list" role="listbox" aria-label="Natijalar" className="space-y-0.5">
              {leadHits.length > 0 && <li role="presentation" className="px-3 pt-1 pb-1 text-xs font-medium text-muted">Lidlar</li>}
              {leadHits.map((h, i) => row(h, i))}
              {contactHits.length > 0 && <li role="presentation" className="px-3 pt-3 pb-1 text-xs font-medium text-muted">Mijozlar</li>}
              {contactHits.map((h, i) => row(h, leadHits.length + i))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
