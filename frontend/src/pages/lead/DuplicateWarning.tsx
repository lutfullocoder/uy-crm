import { useQuery } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import type { Lead, Paginated } from '../../api/types'

/** Takror raqam (TZ 12): shu telefon bilan boshqa lidlar bo'lsa — qaysi mijoz, qaysi etap, havola. */
export function DuplicateWarning({ lead }: { lead: Lead }) {
  const phone = lead.contact.phones[0]
  const q = useQuery({
    queryKey: ['leads', 'dups', lead.id, phone],
    queryFn: () => api<Paginated<Lead>>('/leads/', { query: { q: phone } }),
    enabled: !!phone,
    staleTime: 60_000,
  })
  const others = (q.data?.results ?? []).filter((l) => l.id !== lead.id)
  if (!others.length) return null
  return (
    <div className="rounded-lg border border-danger/40 bg-danger/15 p-4 text-sm text-danger-text" role="alert">
      <div className="mb-1 flex items-center gap-2 font-semibold">
        <AlertTriangle size={16} /> Takror raqam: yana {others.length} ta lid
      </div>
      <ul className="space-y-1">
        {others.slice(0, 3).map((l) => (
          <li key={l.id}>
            <Link to={`/leads/${l.id}`} className="underline underline-offset-2 hover:no-underline">
              {l.contact.full_name || `Lid #${l.id}`}
            </Link>{' '}
            · {l.stage.name}
            {l.responsible?.full_name && ` · ${l.responsible.full_name}`}
          </li>
        ))}
      </ul>
    </div>
  )
}
