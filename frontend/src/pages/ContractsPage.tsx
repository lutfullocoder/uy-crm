import { Phone, Search } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { listOf } from '../api/client'
import { CONTRACT_STATUS, useContracts } from '../api/contracts'
import { ContractDetail, ContractStatusBadge, PaidBar } from '../components/contracts/ContractDetail'
import { Empty, ErrorBox, PageHeader, Spinner } from '../components/ui'
import { dateOnly, moneyExact as money, phone } from '../lib/format'
import { Button, buttonVariants } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

/** Shartnomalar ro'yxati: qidiruv, holat, qarzdorlar (?debt=true). */
export function ContractsPage() {
  const [sp, setSp] = useSearchParams()
  const debt = sp.get('debt') === 'true'
  const status = sp.get('status') ?? ''
  const q = sp.get('q') ?? ''
  const page = Number(sp.get('page') ?? 1)
  const open = sp.get('open')
  const [text, setText] = useState(q)
  const set = (k: string, v: string) =>
    setSp((p) => {
      const n = new URLSearchParams(p)
      if (v) n.set(k, v)
      else n.delete(k)
      if (k !== 'open' && k !== 'page') n.delete('page')
      return n
    })
  const list = useContracts({ debt: debt || undefined, status: status || undefined, q: q || undefined, page, ordering: '-contract_date' })
  const rows = listOf(list.data)
  const count = list.data && 'count' in list.data ? list.data.count : rows.length
  const hasNext = !!(list.data && 'next' in list.data && list.data.next)

  return (
    <div className="p-4 md:p-6">
      <PageHeader title="Shartnomalar" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-line bg-panel p-1 text-sm">
          <button aria-pressed={!debt} className={`rounded-lg px-4 py-1 ${!debt ? 'bg-primary text-white' : ''}`} onClick={() => set('debt', '')}>Hammasi</button>
          <button aria-pressed={debt} className={`rounded-lg px-4 py-1 ${debt ? 'bg-danger-solid text-white' : ''}`} onClick={() => set('debt', 'true')}>Qarzdorlar</button>
        </div>
        <NativeSelect className="w-auto" aria-label="Holat" value={status} onChange={(e) => set('status', e.target.value)}>
          <option value="">Har qanday holat</option>
          {Object.entries(CONTRACT_STATUS).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </NativeSelect>
        <form className="relative" onSubmit={(e) => { e.preventDefault(); set('q', text.trim()) }}>
          <Search size={15} className="absolute top-2.5 left-2.5 text-muted" />
          <Input className="pl-8" placeholder="Raqam yoki mijoz" aria-label="Shartnoma qidirish" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => set('q', text.trim())} />
        </form>
        {list.isFetching && <Spinner />}
        <span className="ml-auto text-xs text-muted">{count} ta</span>
      </div>
      {list.isError && <ErrorBox error={list.error} onRetry={() => list.refetch()} />}
      <Card className="divide-y divide-line">
        {rows.map((c) => {
          const t = c.totals
          return (
            <div key={c.id} className="hover:bg-panel-2">
            <button className="block w-full p-4 text-left text-sm" onClick={() => set('open', String(c.id))}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-semibold">{c.number}</span> · {c.client_name}
                  <div className="truncate text-xs text-muted">{c.apartment} · {dateOnly(c.contract_date)}</div>
                </div>
                <div className="flex items-center gap-4 text-right">
                  <div>
                    <div className="font-medium">{money(c.price, c.currency)}</div>
                    <div className="text-xs text-muted">qoldiq {money(t.remaining, c.currency)}</div>
                  </div>
                  <ContractStatusBadge status={c.status} />
                </div>
              </div>
              <div className="mt-2 flex items-center gap-4">
                <div className="flex-1"><PaidBar c={c} /></div>
                {Number(t.overdue) > 0 && <span className="text-xs font-medium text-danger-text">Muddati o'tgan {money(t.overdue, c.currency)}</span>}
                {Number(t.overdue) === 0 && t.next_due_date && <span className="text-xs text-muted">Keyingi {dateOnly(t.next_due_date)}</span>}
              </div>
              {c.cancel_requested && c.status !== 'cancelled' && <div className="mt-1 text-xs text-warning-text">Bekor qilish — ROP tasdig'i kutilmoqda</div>}
            </button>
            {c.client_phone && (
              <a href={`tel:${c.client_phone}`} className="mx-4 mb-3 inline-flex min-h-11 items-center gap-1 text-xs text-primary-text hover:underline md:min-h-0" aria-label={`${c.client_name}ga qo'ng'iroq: ${c.client_phone}`}>
                <Phone size={12} /> {phone(c.client_phone)}
              </a>
            )}
            </div>
          )
        })}
        {list.data && !rows.length && <Empty hint={debt ? "Muddati o'tgan to'lov yo'q." : "Shartnoma lid kartasidagi «To'lov» bo'limidan, faol sotuvdan tuziladi."} action={!debt && <Link to="/leads" data-slot="button" className={buttonVariants({ variant: 'outline' })}>Lidlarga o'tish</Link>}>{debt ? "Qarzdor yo'q" : "Shartnoma yo'q"}</Empty>}
      </Card>
      {(page > 1 || hasNext) && (
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="outline" disabled={page <= 1} onClick={() => set('page', String(page - 1))}>Oldingi</Button>
          <span className="self-center text-sm">{page}</span>
          <Button variant="outline" disabled={!hasNext} onClick={() => set('page', String(page + 1))}>Keyingi</Button>
        </div>
      )}
      {open && <ContractDetail id={Number(open)} onClose={() => set('open', '')} />}
    </div>
  )
}
