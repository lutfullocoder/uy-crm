import { useSearchParams } from 'react-router'
import { listOf } from '../api/client'
import { PAYMENT_STATUS, usePayments } from '../api/contracts'
import { useAuth } from '../auth/AuthContext'
import { ContractDetail } from '../components/contracts/ContractDetail'
import { PaymentRow } from '../components/contracts/Payments'
import { Empty, ErrorBox, PageHeader, Spinner } from '../components/ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/** To'lovlar: ROP uchun avval tasdiq kutayotganlar. */
export function PaymentsPage() {
  const { hasRole } = useAuth()
  const [sp, setSp] = useSearchParams()
  const status = sp.get('status') ?? (hasRole('rop') ? 'pending' : '')
  const from = sp.get('date_from') ?? ''
  const to = sp.get('date_to') ?? ''
  const page = Number(sp.get('page') ?? 1)
  const open = sp.get('open')
  const set = (k: string, v: string) =>
    setSp((p) => {
      const n = new URLSearchParams(p)
      n.set(k, v)
      if (!v && k !== 'status') n.delete(k)
      if (k !== 'open' && k !== 'page') n.delete('page')
      return n
    })
  const list = usePayments({ status: status || undefined, date_from: from || undefined, date_to: to || undefined, page, ordering: '-created_at' })
  const rows = listOf(list.data)
  const hasNext = !!(list.data && 'next' in list.data && list.data.next)
  const tabs: [string, string][] = [['pending', 'Tasdiq kutmoqda'], ['approved', 'Tasdiqlangan'], ['rejected', 'Rad etilgan'], ['', 'Hammasi']]

  return (
    <div className="page-container">
      <PageHeader title="To'lovlar" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap rounded-lg border border-line bg-panel p-1 text-sm">
          {tabs.map(([k, label]) => (
            <button key={k} aria-pressed={status === k} className={`rounded-lg px-4 py-1 ${status === k ? 'bg-primary text-white' : ''}`} onClick={() => set('status', k)}>
              {label}
            </button>
          ))}
        </div>
        <Input type="date" className="w-auto" value={from} onChange={(e) => set('date_from', e.target.value)} aria-label="Sanadan" />
        <span className="text-muted">—</span>
        <Input type="date" className="w-auto" value={to} onChange={(e) => set('date_to', e.target.value)} aria-label="Sanagacha" />
        {list.isFetching && <Spinner />}
      </div>
      {list.isError && <ErrorBox error={list.error} onRetry={() => list.refetch()} />}
      <div className="space-y-2">
        {rows.map((p) => (
          <div key={p.id} className="bg-panel">
            <PaymentRow p={p} onOpenContract={(id) => set('open', String(id))} />
          </div>
        ))}
        {list.data && !rows.length && <Empty>{status === 'pending' ? "Tasdiq kutayotgan to'lov yo'q" : `${PAYMENT_STATUS[status]?.label ?? ''} to'lov yo'q`}</Empty>}
      </div>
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
