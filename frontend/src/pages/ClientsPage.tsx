import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api } from '../api/client'
import type { Contact, Paginated } from '../api/types'
import { Avatar, Empty, ErrorBox, PageHeader, Spinner } from '../components/ui'
import { dateOnly, phone } from '../lib/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

/** Mijozlar (kontaktlar): qidiruv, telefonlar; bosilsa shu mijozning lidlari. */
export function ClientsPage() {
  const [sp, setSp] = useSearchParams()
  const q = sp.get('q') ?? ''
  const page = Number(sp.get('page') ?? 1)
  const [text, setText] = useState(q)
  const list = useQuery({
    queryKey: ['contacts', q, page],
    queryFn: () => api<Paginated<Contact>>('/contacts/', { query: { search: q || undefined, page, ordering: '-created_at' } }),
    placeholderData: keepPreviousData,
  })
  const go = (patch: Record<string, string>) =>
    setSp((p) => {
      const n = new URLSearchParams(p)
      for (const [k, v] of Object.entries(patch)) {
        if (v) n.set(k, v)
        else n.delete(k)
      }
      return n
    })
  const rows = list.data?.results ?? []

  return (
    <div className="p-4 md:p-6">
      <PageHeader title="Mijozlar">
        {list.data && <span className="text-sm text-muted tabular-nums">Jami {list.data.count}</span>}
      </PageHeader>
      <form className="relative mb-4 max-w-md" onSubmit={(e) => { e.preventDefault(); go({ q: text.trim(), page: '' }) }}>
        <Search size={16} className="absolute top-3 left-3 text-muted" />
        <Input className="pl-10" placeholder="Ism yoki telefon" aria-label="Mijoz qidirish" value={text} onChange={(e) => setText(e.target.value)} />
      </form>
      {list.isError && <ErrorBox error={list.error} onRetry={() => list.refetch()} />}
      <Card className="divide-y divide-line">
        {rows.map((c) => {
          const first = c.phones[0]
          return (
            <Link
              key={c.id}
              to={`/leads?view=list&q=${encodeURIComponent(first ?? c.full_name ?? '')}`}
              className="flex items-center gap-4 p-4 hover:bg-panel-2"
            >
              <Avatar name={c.full_name || '?'} seed={c.id} size={36} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{c.full_name || 'Ismsiz'}</div>
                <div className="truncate text-xs text-muted tabular-nums">{c.phones.map(phone).join(' · ') || "Telefon yo'q"}</div>
              </div>
              <span className="hidden text-xs text-muted sm:block">{dateOnly(c.created_at)}</span>
            </Link>
          )
        })}
        {list.isLoading && <div className="flex justify-center p-8"><Spinner /></div>}
        {list.data && !rows.length && <Empty hint="Ismni yoki telefonning oxirgi raqamlarini yozib ko'ring.">Mijoz topilmadi</Empty>}
      </Card>
      {(page > 1 || list.data?.next) && (
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="outline" disabled={page <= 1} onClick={() => go({ page: String(page - 1) })}>Oldingi</Button>
          <span className="self-center text-sm tabular-nums">{page}</span>
          <Button variant="outline" disabled={!list.data?.next} onClick={() => go({ page: String(page + 1) })}>Keyingi</Button>
        </div>
      )}
    </div>
  )
}
