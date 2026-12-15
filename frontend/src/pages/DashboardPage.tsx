import { Target } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { buildQuery } from '../api/client'
import { useDashboard, useDashboardStaff, useProjects, useUsers, type DashboardParams } from '../api/queries'
import type { DashboardPeriod, User } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { useRealtyEnabled } from '../api/config'
import { Empty, ErrorBox, PageHeader, PageLoader } from '../components/ui'
import { money, period } from '../lib/format'
import { pct, revenueText } from './dashboard/format'
import { StaffTable } from './dashboard/StaffTable'
import { PlansDialog } from './dashboard/PlansDialog'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

const PERIODS: { key: DashboardPeriod; label: string }[] = [
  { key: 'today', label: 'Bugun' },
  { key: 'yesterday', label: 'Kecha' },
  { key: 'week', label: 'Hafta' },
  { key: 'month', label: 'Oy' },
  { key: 'custom', label: 'Davr' },
]


function Tile({ label, value, hint, to, tone }: { label: string; value: ReactNode; hint?: string; to?: string; tone?: 'red' }) {
  // So'mdagi katta summa (3 000 000 so'm) plitkaga sig'ishi uchun shrift kichrayadi; to'liq qiymat — title'da.
  const long = typeof value === 'string' && value.length > 9
  const body = (
    <>
      <div className="text-sm text-muted">{label}</div>
      <div
        title={typeof value === 'string' ? value : undefined}
        className={`mt-2 truncate font-semibold leading-none tabular-nums ${long ? 'text-lg leading-8' : 'text-kpi'} ${tone === 'red' && Number(value) ? 'text-danger-text' : ''}`}
      >
        {value}
      </div>
      {hint && <div className="mt-2 truncate text-xs text-muted">{hint}</div>}
    </>
  )
  return to ? (
    <Card asChild><Link to={to} className="p-4 transition hover:border-primary/40 hover:shadow-sm">{body}</Link></Card>
  ) : (
    <Card className="p-4">{body}</Card>
  )
}

function Bars({ title, rows }: { title: string; rows: { label: string; count: number; to?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count))
  return (
    <Card className="p-4">
      <h3 className="mb-4 text-sm font-semibold">{title}</h3>
      {rows.length ? (
        <div className="space-y-2">
          {rows.map((r) => {
            const inner = (
              <>
                <div className="mb-1 flex justify-between">
                  <span className="truncate text-muted">{r.label}</span>
                  <span className="font-medium">{r.count}</span>
                </div>
                <div className="h-1.5 rounded-full bg-panel-2">
                  <div className="h-1.5 rounded-full bg-primary" style={{ width: `${(r.count / max) * 100}%` }} />
                </div>
              </>
            )
            return r.to ? (
              <Link key={r.label} to={r.to} className="block text-sm hover:opacity-80">{inner}</Link>
            ) : (
              <div key={r.label} className="text-sm">{inner}</div>
            )
          })}
        </div>
      ) : (
        <Empty>Ma'lumot yo'q</Empty>
      )}
    </Card>
  )
}

function PlanBar({ label, fact, plan, percent }: { label: string; fact: string; plan: string; percent: number | null }) {
  const w = Math.min(100, Math.max(0, percent ?? 0))
  return (
    <div className="text-sm">
      <div className="mb-1 flex justify-between gap-2">
        <span className="text-muted">{label}</span>
        <span>
          <b>{fact}</b> <span className="text-muted">/ {plan}</span> <span className="ml-1 font-medium text-primary-text">{pct(percent)}</span>
        </span>
      </div>
      <div className="h-2 rounded-full bg-panel-2">
        <div className={`h-2 rounded-full ${w >= 100 ? 'bg-success' : 'bg-primary'}`} style={{ width: `${w}%` }} />
      </div>
    </div>
  )
}

export function DashboardPage() {
  const realty = useRealtyEnabled()
  const { user, hasRole } = useAuth()
  const isRop = hasRole('rop')
  const [sp, setSp] = useSearchParams()
  const [plansOpen, setPlansOpen] = useState(false)
  const params: DashboardParams = {
    period: (sp.get('period') as DashboardPeriod) || 'today',
    date_from: sp.get('date_from') || undefined,
    date_to: sp.get('date_to') || undefined,
    user: sp.get('user') || undefined,
    project: sp.get('project') || undefined,
  }
  const d = useDashboard(params)
  const staff = useDashboardStaff(params, isRop)
  const users = useUsers(isRop)
  const projects = useProjects()

  function set(patch: Record<string, string | undefined>) {
    const next = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setSp(next, { replace: true })
  }

  const staffUser: User | undefined = users.data?.results.find((u) => String(u.id) === params.user)
  // Raqam bosilganda lidlar ro'yxatiga mos filtr bilan o'tish.
  function leads(extra: Record<string, string | number[] | string[] | undefined>, withPeriod = true) {
    const who =
      params.user && staffUser
        ? staffUser.role === 'office_manager'
          ? { office_manager: params.user }
          : { responsible: params.user }
        : {}
    const range = withPeriod && d.data ? { created_from: d.data.period.from, created_to: d.data.period.to } : {}
    return `/leads${buildQuery({ view: 'list', ...range, ...who, ...extra })}`
  }

  const data = d.data
  const plan = data?.sales.plan

  return (
    <div className="p-4 md:p-6">
      <PageHeader title={`Salom, ${user?.first_name || user?.full_name || user?.username}!`}>
        {isRop && (
          <Button variant="outline" onClick={() => setPlansOpen(true)}>
            <Target size={16} /> Rejalar
          </Button>
        )}
      </PageHeader>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <div className="flex overflow-x-auto rounded-lg border border-line bg-panel p-1">
          {PERIODS.map((p) => (
            <Button
              key={p.key}
              onClick={() => set({ period: p.key === 'today' ? undefined : p.key })}
              variant={params.period === p.key ? 'default' : 'ghost'} className="shrink-0 px-4 py-2"
            >
              {p.label}
            </Button>
          ))}
        </div>
        {params.period === 'custom' && (
          <>
            <Input type="date" className="w-auto" value={params.date_from ?? ''} onChange={(e) => set({ date_from: e.target.value })} aria-label="Boshlanish" />
            <Input type="date" className="w-auto" value={params.date_to ?? ''} onChange={(e) => set({ date_to: e.target.value })} aria-label="Tugash" />
          </>
        )}
        {isRop && (
          <NativeSelect className="w-auto" value={params.user ?? ''} onChange={(e) => set({ user: e.target.value })} aria-label="Xodim">
            <option value="">Barcha xodimlar</option>
            {users.data?.results.filter((u) => u.role !== 'rop').map((u) => (
              <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
            ))}
          </NativeSelect>
        )}
        {(projects.data?.length ?? 0) > 1 && (
          <NativeSelect className="w-auto" value={params.project ?? ''} onChange={(e) => set({ project: e.target.value })} aria-label="Loyiha">
            <option value="">Barcha loyihalar</option>
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </NativeSelect>
        )}
        {data && <span className="text-xs text-muted tabular-nums">{period(data.period.from, data.period.to)}</span>}
      </div>

      {params.period === 'custom' && (!params.date_from || !params.date_to) ? (
        <Empty>Davr boshlanishi va tugashini tanlang</Empty>
      ) : d.isPending ? (
        <PageLoader variant="cards" />
      ) : d.isError ? (
        <ErrorBox error={d.error} onRetry={() => d.refetch()} />
      ) : data ? (
        <div className="space-y-6">
          <section>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Lidlar va vazifalar</h2>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
              <Tile label="Yangi lidlar" value={data.leads.created} hint={`Qaytgan: ${data.leads.returned}`} to={leads({})} />
              <Tile label="Ishlanmagan" value={data.leads.new} to={leads({ state: ['new'] }, false)} />
              <Tile label="Ishda" value={data.leads.in_work} hint={`Eski: ${data.leads.stale}`} to={leads({ state: ['in_work'] }, false)} />
              <Tile label="Sifatli / sifatsiz" value={`${data.leads.qualified} / ${data.leads.unqualified}`} hint={`Qayta aloqa kutmoqda: ${data.leads.waiting_return}`} />
              <Tile label="Muddati o'tgan" value={data.tasks.overdue} tone="red" to={leads({ task_status: 'overdue' }, false)} hint={`Bugun: ${data.tasks.today}, bajarildi: ${data.tasks.completed}`} />
              <Tile label="Vazifasiz lidlar" value={data.tasks.leads_without_task} tone="red" to={leads({ task_status: 'none' }, false)} />
            </div>
          </section>

          <section>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Qo'ng'iroqlar va sotuv</h2>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
              <Tile label="Kiruvchi / chiquvchi" value={`${data.calls.inbound} / ${data.calls.outbound}`} hint={`Javob: ${data.calls.answered}, suhbat: ${data.calls.talk_minutes} daq`} />
              <Tile
                label="Javobsiz"
                value={data.calls.missed}
                tone="red"
                hint={data.calls.first_response_seconds != null ? `Birinchi javob: ${Math.round(data.calls.first_response_seconds / 60)} daq` : undefined}
              />
              <Tile label="Uchrashuvlar" value={data.sales.meetings_booked} hint={`Keldi: ${data.sales.meetings_held}, kelmadi: ${data.sales.no_show}`} to={hasRole('office_manager', 'rop') ? '/calendar' : undefined} />
              {realty && <Tile label="Bronlar" value={data.sales.bookings} />}
              <Tile label="Sotuvlar" value={data.sales.sales} hint={realty ? `Maydon: ${Number(data.sales.sold_area)} m²` : undefined} />
              <Tile label="Tushum" value={revenueText(data.sales.revenue)} />
            </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="p-4 lg:col-span-2">
              <div className="mb-4 flex items-baseline justify-between">
                <h3 className="text-sm font-semibold">Voronka</h3>
                <span className="text-xs text-muted">Kogorta: {data.funnel.cohort} lid</span>
              </div>
              <div className="space-y-2">
                <div className="hidden gap-4 text-xs text-muted sm:flex">
                  <span className="w-36 shrink-0" />
                  <span className="flex-1" />
                  <span className="w-10 text-right">Soni</span>
                  <span className="w-24 text-right">Summa</span>
                  <span className="w-14 text-right">Konv.</span>
                  <span className="w-14 text-right">O'rt. kun</span>
                </div>
                {data.funnel.stages.map((s) => {
                  const max = Math.max(1, ...data.funnel.stages.map((x) => x.reached ?? x.count))
                  const v = s.reached ?? s.count
                  return (
                    <Link key={s.stage} to={leads({ stage: [s.stage] }, false)} className="flex items-center gap-4 rounded text-sm hover:bg-panel-2">
                      <span className="w-28 shrink-0 truncate text-muted sm:w-36">{s.name}</span>
                      <div className="h-5 flex-1 rounded bg-panel-2">
                        <div className="h-5 rounded" style={{ width: `${(v / max) * 100}%`, background: s.color || 'var(--color-primary)', minWidth: v ? 4 : 0 }} />
                      </div>
                      <span className="w-10 text-right font-medium">{s.count}</span>
                      <span className="hidden w-24 truncate text-right text-xs text-muted sm:block">{revenueText(s.amount) === '0' ? '' : revenueText(s.amount)}</span>
                      <span className="hidden w-14 text-right text-xs text-muted sm:block">{s.conversion != null ? pct(s.conversion) : ''}</span>
                      <span className="hidden w-14 text-right text-xs text-muted sm:block">{s.avg_days != null ? s.avg_days.toFixed(1) : ''}</span>
                    </Link>
                  )
                })}
              </div>
            </Card>
            <div className="space-y-4">
              <Card className="space-y-4 p-4">
                <h3 className="text-sm font-semibold">Reja / fakt</h3>
                {plan ? (
                  <>
                    <PlanBar label="Uchrashuvlar" fact={String(data.sales.meetings_booked)} plan={String(plan.meetings)} percent={plan.meetings_pct} />
                    <PlanBar label="Sotuvlar" fact={String(data.sales.sales)} plan={String(plan.sales)} percent={plan.sales_pct} />
                    <PlanBar
                      label="Tushum"
                      fact={money(data.sales.revenue[plan.currency] ?? '0', plan.currency)}
                      plan={money(plan.revenue, plan.currency)}
                      percent={plan.revenue_pct}
                    />
                  </>
                ) : (
                  <div className="text-xs text-muted">
                    Bu oy uchun reja qo'yilmagan.{' '}
                    {isRop && (
                      <button className="text-primary-text underline" onClick={() => setPlansOpen(true)}>Reja qo'yish</button>
                    )}
                  </div>
                )}
              </Card>
              <Bars
                title="Manbalar"
                rows={data.leads.by_source.map((r) => ({
                  label: r.source || 'Manbasiz',
                  count: r.count,
                  to: r.source_id != null ? leads({ source: [r.source_id] }) : undefined,
                }))}
              />
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Bars title={`Yo'qotish sabablari (${data.losses.total})`} rows={data.losses.by_reason.map((r) => ({ label: r.reason || 'Sababsiz', count: r.count }))} />
            <Bars title="Qaysi etapda yo'qotildi" rows={data.losses.by_stage.map((r) => ({ label: r.stage, count: r.count }))} />
          </div>

          {isRop && staff.data && <StaffTable rows={staff.data} onPick={(u) => set({ user: String(u) })} />}
        </div>
      ) : null}
      {plansOpen && <PlansDialog onClose={() => setPlansOpen(false)} />}
    </div>
  )
}
