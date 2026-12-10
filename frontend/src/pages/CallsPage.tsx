import { Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Search } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useCallList, type CallFilters } from '../api/calls'
import { useOriginate } from '../api/deals'
import { useUsers } from '../api/queries'
import type { Call } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { CallRecording } from '../components/CallRecording'
import { Empty, ErrorBox, PageHeader, Spinner } from '../components/ui'
import { callLabel, duration } from '../lib/calls'
import { dateTime, phone } from '../lib/format'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

const KINDS: [string, string, Partial<CallFilters>][] = [
  ['', 'Hammasi', {}],
  ['inbound', 'Kiruvchi', { direction: 'inbound' }],
  ['outbound', 'Chiquvchi', { direction: 'outbound' }],
  ['missed', 'Javobsiz', { direction: 'inbound', status: 'missed' }],
]

/** Javobsiz kiruvchi qo'ng'iroqqa shu yerdan qayta qo'ng'iroq (avval xodimning telefoni jiringlaydi). */
function CallBack({ c }: { c: Call }) {
  const originate = useOriginate()
  return (
    <span className="inline-flex items-center gap-2">
      {originate.isError && <span className="text-xs text-danger-text">{originate.error.message}</span>}
      {originate.isSuccess && <span className="text-xs text-success-text">Telefoningiz jiringlaydi</span>}
      <Button
 variant="outline" className="size-10 shrink-0 p-0"
        onClick={() => originate.mutate({ lead: c.lead!, phone: c.phone })}
        disabled={originate.isPending}
        aria-label={`Qayta qo'ng'iroq: ${c.lead_name || c.phone}`}
        title="Qayta qo'ng'iroq"
      >
        <Phone size={16} />
      </Button>
    </span>
  )
}

function CallItem({ c }: { c: Call }) {
  const missed = c.status === 'missed'
  const Icon = missed ? PhoneMissed : c.direction === 'inbound' ? PhoneIncoming : PhoneOutgoing
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4 text-sm">
      <Icon size={18} className={`shrink-0 ${missed ? 'text-danger-text' : 'text-success-text'}`} aria-hidden />
      <div className="min-w-0 flex-1 basis-48">
        {c.lead ? (
          <Link to={`/leads/${c.lead}`} className="font-medium text-primary-text hover:underline">{c.lead_name || phone(c.phone)}</Link>
        ) : (
          <span className="font-medium">{phone(c.phone) || "Noma'lum raqam"}</span>
        )}
        <div className="text-xs text-muted tabular-nums">
          {callLabel(c)} · {c.lead_name ? `${phone(c.phone)} · ` : ''}{dateTime(c.started_at)}
        </div>
      </div>
      <div className="w-32 text-xs text-muted">{c.user_name || (c.extension ? `Ichki ${c.extension}` : '—')}</div>
      <div className="w-16 text-right tabular-nums">{c.talk_seconds ? duration(c.talk_seconds) : '—'}</div>
      <div className="flex min-w-14 justify-end">
        {c.has_recording && <CallRecording callId={c.id} />}
        {missed && c.direction === 'inbound' && c.lead && <CallBack c={c} />}
      </div>
    </div>
  )
}

/** Qo'ng'iroqlar tarixi: operator — o'z lidlari va o'z qo'ng'iroqlari, ROP — hammasi (server toraytiradi). */
export function CallsPage() {
  const [sp, setSp] = useSearchParams()
  const { hasRole } = useAuth()
  const isRop = hasRole('rop')
  const users = useUsers(isRop)
  const kind = KINDS.find(([k]) => k === (sp.get('kind') ?? '')) ?? KINDS[0]
  const page = Number(sp.get('page') ?? 1)
  const [text, setText] = useState(sp.get('phone') ?? '')
  const filters: CallFilters = {
    ...kind[2],
    user: sp.get('user') || undefined,
    date_from: sp.get('date_from') || undefined,
    date_to: sp.get('date_to') || undefined,
    phone: sp.get('phone') || undefined,
    page,
  }
  const list = useCallList(filters)
  const go = (patch: Record<string, string | undefined>) =>
    setSp((p) => {
      const n = new URLSearchParams(p)
      for (const [k, v] of Object.entries(patch)) {
        if (v) n.set(k, v)
        else n.delete(k)
      }
      if (!('page' in patch)) n.delete('page')
      return n
    }, { replace: true })
  const rows = list.data?.results ?? []
  const filtered = Boolean(kind[0] || filters.user || filters.date_from || filters.date_to || filters.phone)

  return (
    <div className="p-4 md:p-6">
      <PageHeader title="Qo'ng'iroqlar">
        {list.data && <span className="text-sm text-muted tabular-nums">Jami {list.data.count}</span>}
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex w-fit max-w-full overflow-x-auto rounded-lg border border-line bg-panel p-1" role="group" aria-label="Qo'ng'iroq turi">
          {KINDS.map(([k, label]) => (
            <Button
              key={k || 'all'}
              aria-pressed={kind[0] === k}
              variant={kind[0] === k ? 'default' : 'ghost'} className="shrink-0 px-4 py-2"
              onClick={() => go({ kind: k || undefined })}
            >
              {label}
            </Button>
          ))}
        </div>
        <Input type="date" className="w-auto" aria-label="Sanadan" value={filters.date_from ?? ''} onChange={(e) => go({ date_from: e.target.value })} />
        <Input type="date" className="w-auto" aria-label="Sanagacha" value={filters.date_to ?? ''} onChange={(e) => go({ date_to: e.target.value })} />
        {isRop && (
          <NativeSelect className="w-auto" value={filters.user ?? ''} onChange={(e) => go({ user: e.target.value })} aria-label="Xodim">
            <option value="">Barcha xodimlar</option>
            {users.data?.results.map((u) => (
              <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
            ))}
          </NativeSelect>
        )}
        <form className="relative w-full sm:w-56" onSubmit={(e) => { e.preventDefault(); go({ phone: text.replace(/\D/g, '') }) }}>
          <Search size={16} className="absolute left-3 top-3 text-muted" />
          <Input className="pl-10" inputMode="tel" placeholder="Raqam bo'yicha" aria-label="Raqam bo'yicha qidirish" value={text} onChange={(e) => setText(e.target.value)} />
        </form>
      </div>

      {list.isError && <ErrorBox error={list.error} onRetry={() => list.refetch()} />}
      <Card className={`divide-y divide-line transition-opacity ${list.isPlaceholderData ? 'opacity-60' : ''}`} aria-busy={list.isFetching}>
        {rows.map((c) => (
          <CallItem key={c.id} c={c} />
        ))}
        {list.isLoading && <div className="flex justify-center p-8"><Spinner /></div>}
        {list.data && !rows.length && (
          <Empty hint={filtered ? "Filtrni o'zgartirib ko'ring." : "Qo'ng'iroqlar onlinePBX ulangach shu yerda ko'rinadi. Lid kartasidagi «Qo'ng'iroq» tugmasi bilan qo'ng'iroq qiling."}>
            Qo'ng'iroq topilmadi
          </Empty>
        )}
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
