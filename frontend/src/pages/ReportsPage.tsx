import { useNavigate, useSearchParams } from 'react-router'
import { useDashboardStaff, type DashboardParams } from '../api/queries'
import type { DashboardPeriod } from '../api/types'
import { ErrorBox, PageHeader, Skeleton } from '../components/ui'
import { StaffTable } from './dashboard/StaffTable'

const PERIODS: [DashboardPeriod, string][] = [['today', 'Bugun'], ['yesterday', 'Kecha'], ['week', 'Hafta'], ['month', 'Oy'], ['custom', 'Davr']]

/** Hisobotlar (ROP): xodimlar bo'yicha davr hisoboti. */
export function ReportsPage() {
  const [sp, setSp] = useSearchParams()
  const nav = useNavigate()
  const params: DashboardParams = {
    period: (sp.get('period') as DashboardPeriod) || 'month',
    date_from: sp.get('date_from') || undefined,
    date_to: sp.get('date_to') || undefined,
  }
  const staff = useDashboardStaff(params, true)
  const set = (k: string, v: string) =>
    setSp((p) => {
      const n = new URLSearchParams(p)
      if (v) n.set(k, v)
      else n.delete(k)
      return n
    }, { replace: true })

  return (
    <div className="p-4 md:p-6">
      <PageHeader title="Hisobotlar" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-line bg-panel p-1" role="tablist">
          {PERIODS.map(([k, label]) => (
            <button
              key={k}
              role="tab"
              aria-selected={params.period === k}
              className={`h-8 rounded-lg px-4 text-sm ${params.period === k ? 'bg-primary font-semibold text-white' : 'text-muted hover:text-text'}`}
              onClick={() => set('period', k)}
            >
              {label}
            </button>
          ))}
        </div>
        {params.period === 'custom' && (
          <>
            <input type="date" className="input w-auto" aria-label="Sanadan" value={params.date_from ?? ''} onChange={(e) => set('date_from', e.target.value)} />
            <input type="date" className="input w-auto" aria-label="Sanagacha" value={params.date_to ?? ''} onChange={(e) => set('date_to', e.target.value)} />
          </>
        )}
      </div>
      {staff.isError && <ErrorBox error={staff.error} onRetry={() => staff.refetch()} />}
      {staff.isLoading && <Skeleton lines={6} />}
      {staff.data && (
        <StaffTable
          title="Xodimlar bo'yicha"
          rows={staff.data}
          onPick={(u) => nav(`/?period=${params.period}&user=${u}${params.date_from ? `&date_from=${params.date_from}&date_to=${params.date_to ?? ''}` : ''}`)}
        />
      )}
      <p className="mt-4 text-xs text-muted">Xodim qatorini bossangiz, uning ish stoli (voronka, manbalar, reja) ochiladi.</p>
    </div>
  )
}
