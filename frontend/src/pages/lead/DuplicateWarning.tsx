import { useQuery } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import { useMergeLead } from '../../api/queries'
import type { Lead, Paginated } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useConfirm } from '../../components/confirmContext'
import { ErrorBox } from '../../components/ui'

/** Takror raqam (TZ 12): shu telefon bilan boshqa lidlar bo'lsa — qaysi mijoz, qaysi etap, havola. */
export function DuplicateWarning({ lead }: { lead: Lead }) {
  const phone = lead.contact.phones[0]
  const q = useQuery({
    queryKey: ['leads', 'dups', lead.id, phone],
    queryFn: () => api<Paginated<Lead>>('/leads/', { query: { q: phone } }),
    enabled: !!phone,
    staleTime: 60_000,
  })
  const { hasRole } = useAuth()
  const confirm = useConfirm()
  const merge = useMergeLead(lead.id)
  const others = (q.data?.results ?? []).filter((l) => l.id !== lead.id)
  if (!others.length) return null

  async function mergeIn(other: Lead) {
    const ok = await confirm({
      title: `Lid #${other.id} shu lidga qo'shilsinmi?`,
      message: "Uning izohlari, vazifalari, qo'ng'iroqlari va lentasi shu yerga o'tadi, telefonlari qo'shiladi, bo'sh maydonlar to'ldiriladi. Lid #" + other.id + ' o\'chadi.',
      confirmLabel: 'Birlashtirish',
    })
    if (ok) merge.mutate(other.id)
  }
  return (
    <div className="rounded-lg border border-danger/40 bg-danger/15 p-4 text-sm text-danger-text" role="alert">
      <div className="mb-1 flex items-center gap-2 font-semibold">
        <AlertTriangle size={16} /> Takror raqam: yana {others.length} ta lid
      </div>
      <ul className="space-y-1">
        {others.slice(0, 3).map((l) => (
          <li key={l.id}>
            <Link to={`/leads/${l.id}`} className="underline underline-offset-2 hover:no-underline">
              {l.name || `Lid #${l.id}`}
            </Link>{' '}
            · {l.stage.name}
            {l.responsible?.full_name && ` · ${l.responsible.full_name}`}
            {hasRole('rop') && (
              <button className="ml-2 font-medium underline underline-offset-2 hover:no-underline" disabled={merge.isPending} onClick={() => mergeIn(l)}>
                Shu lidga qo'shish
              </button>
            )}
          </li>
        ))}
      </ul>
      {merge.isError && <div className="mt-2"><ErrorBox error={merge.error} /></div>}
    </div>
  )
}
