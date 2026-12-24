import { ArrowUpRight, ChevronRight, Target } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { buildQuery } from '../api/client'
import { useDashboard, useDashboardStaff, useProjects, useUsers, type DashboardParams } from '../api/queries'
import type { DashboardPeriod, User } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { useRealtyEnabled } from '../api/config'
import { Empty, ErrorBox, PageHeader, PageLoader } from '../components/ui'
import { money, period } from '../lib/format'
import { PipelineSelect } from '../components/PipelineSelect'
import { FILTER_SELECT, FILTER_SELECTS, usePipelineChoice } from '../lib/pipelineChoice'
import { ALL_PIPELINES } from '../lib/pipelines'
import { FunnelPipelines } from './dashboard/FunnelPipelines'
import { pct, revenueText } from './dashboard/format'
import { StaffTable } from './dashboard/StaffTable'
import { PlansDialog } from './dashboard/PlansDialog'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/ui/select-field'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import { SegmentedControl } from '@/components/ui/segmented'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

const PERIODS: { value: DashboardPeriod; label: string }[] = [
  { value: 'today', label: 'Bugun' },
  { value: 'yesterday', label: 'Kecha' },
  { value: 'week', label: 'Hafta' },
  { value: 'month', label: 'Oy' },
  { value: 'custom', label: 'Davr' },
]

/** Asosiy ko'rsatkich: bitta kartada yonma-yon, katta raqam + izoh. Bosilsa mos ro'yxat. */
function Kpi({ label, value, hint, to }: { label: string; value: ReactNode; hint?: ReactNode; to?: string }) {
  // So'mdagi katta summa sig'ishi uchun shrift kichrayadi; to'liq qiymat — title'da.
  const long = typeof value === 'string' && value.length > 10
  const body = (
    <>
      <div className="flex items-center justify-between gap-2 text-sm text-muted">
        <span className="truncate">{label}</span>
        {to && <ArrowUpRight size={14} className="shrink-0 text-faint opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />}
      </div>
      <div
        title={typeof value === 'string' ? value : undefined}
        className={cn('mt-2 truncate font-semibold tabular-nums', long ? 'text-xl leading-[2.125rem] tracking-tight' : 'text-kpi')}
      >
        {value}
      </div>
      {hint && <div className="mt-1 truncate text-xs text-muted">{hint}</div>}
    </>
  )
  const cls = 'group block min-w-0 bg-panel px-5 py-4'
  return to ? (
    <Link to={to} className={cn(cls, 'transition-colors duration-150 hover:bg-panel-2/50 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none')}>{body}</Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/** "Diqqat talab qiladi" qatori: son 0 bo'lmasa ajralib turadi. */
function Signal({ label, value, hint, to, tone = 'danger' }: { label: string; value: number; hint?: string; to?: string; tone?: 'danger' | 'warning' }) {
  const on = value > 0
  const body = (
    <>
      <span
        className={cn('size-2 shrink-0 rounded-full', on ? (tone === 'danger' ? 'bg-danger' : 'bg-warning') : 'bg-success')}
        aria-hidden
      />
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate', on ? 'text-text' : 'text-muted')}>{label}</span>
        {hint && <span className="block truncate text-xs text-muted">{hint}</span>}
      </span>
      <span className={cn('text-sm font-semibold tabular-nums', on ? (tone === 'danger' ? 'text-danger-text' : 'text-warning-text') : 'text-muted')}>
        {value}
      </span>
      {to && <ChevronRight size={14} className="shrink-0 text-faint" aria-hidden />}
    </>
  )
  const cls = 'flex min-h-12 items-center gap-3 px-4 py-2 text-sm'
  return to ? (
    <Link to={to} className={cn(cls, 'transition-colors duration-150 hover:bg-panel-2/50 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none')}>{body}</Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="text-sm font-semibold">{children}</h2>
      {action}
    </div>
  )
}

function Bars({ rows }: { rows: { label: string; count: number; to?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count))
  if (!rows.length) return <div className="py-6 text-center text-sm text-muted">Ma'lumot yo'q</div>
  return (
    <div className="space-y-3">
      {rows.map((r) => {
        const inner = (
          <>
            <div className="mb-1.5 flex justify-between gap-2">
              <span className="truncate text-muted">{r.label}</span>
              <span className="font-medium tabular-nums">{r.count}</span>
            </div>
            <div className="h-1.5 rounded-full bg-panel-2">
              <div className="h-1.5 rounded-full bg-primary/80" style={{ width: `${(r.count / max) * 100}%` }} />
            </div>
          </>
        )
        return r.to ? (
          <Link key={r.label} to={r.to} className="block rounded-sm text-sm hover:opacity-80">{inner}</Link>
        ) : (
          <div key={r.label} className="text-sm">{inner}</div>
        )
      })}
    </div>
  )
}

/** Ikkinchi darajali raqamlar: ixcham "yorliq — qiymat" ro'yxati. */
function Facts({ rows }: { rows: { label: string; value: ReactNode; to?: string }[] }) {
  return (
    <dl className="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between gap-4 border-b border-line-soft py-2.5 text-sm">
          <dt className="text-muted">{r.label}</dt>
          <dd className="font-medium tabular-nums">
            {r.to ? <Link to={r.to} className="hover:text-primary-text hover:underline">{r.value}</Link> : r.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function PlanBar({ label, fact, plan, percent }: { label: string; fact: string; plan: string; percent: number | null }) {
  const w = Math.min(100, Math.max(0, percent ?? 0))
  return (
    <div className="text-sm">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-muted">{label}</span>
        <span className="tabular-nums">
          <span className="font-medium">{fact}</span> <span className="text-muted">/ {plan}</span>
          <span className={cn('ml-2 text-xs font-medium', w >= 100 ? 'text-success-text' : 'text-primary-text')}>{pct(percent)}</span>
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-panel-2">
        <div className={cn('h-1.5 rounded-full', w >= 100 ? 'bg-success' : 'bg-primary')} style={{ width: `${w}%` }} />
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
  const { value: pipeline } = usePipelineChoice(sp.get('pipeline'))
  const params: DashboardParams = {
    pipeline,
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
    return `/leads${buildQuery({ view: 'list', pipeline: pipeline ?? ALL_PIPELINES, ...range, ...who, ...extra })}`
  }

  const data = d.data
  const plan = data?.sales.plan
  // Valyutalar qo'shilmaydi: birinchisi katta, qolganlari izohda.
  const revenue = Object.entries(data?.sales.revenue ?? {}).filter(([, v]) => Number(v)).map(([c, v]) => money(v, c))

  return (
    <div className="page-container">
      <PageHeader
        title={`Salom, ${user?.first_name || user?.full_name || user?.username}!`}
        description={data ? period(data.period.from, data.period.to) : undefined}
      >
        {isRop && (
          <Button variant="outline" size="sm" onClick={() => setPlansOpen(true)}>
            <Target /> Rejalar
          </Button>
        )}
      </PageHeader>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <SegmentedControl
          label="Davr"
          value={params.period}
          onChange={(v) => set({ period: v === 'today' ? undefined : v })}
          items={PERIODS}
        />
        {params.period === 'custom' && (
          <>
            <Input type="date" className="w-auto" value={params.date_from ?? ''} onChange={(e) => set({ date_from: e.target.value })} aria-label="Boshlanish" />
            <Input type="date" className="w-auto" value={params.date_to ?? ''} onChange={(e) => set({ date_to: e.target.value })} aria-label="Tugash" />
          </>
        )}
        <div className={cn(FILTER_SELECTS, 'empty:hidden sm:ml-auto')}>
          <PipelineSelect value={pipeline} onChange={(v) => set({ pipeline: v })} />
          {isRop && (
            <SelectField className={FILTER_SELECT} value={params.user ?? ''} onChange={(e) => set({ user: e.target.value })} aria-label="Xodim">
              <option value="">Barcha xodimlar</option>
              {users.data?.results.filter((u) => u.role !== 'rop').map((u) => (
                <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
              ))}
            </SelectField>
          )}
          {(projects.data?.length ?? 0) > 1 && (
            <SelectField className={FILTER_SELECT} value={params.project ?? ''} onChange={(e) => set({ project: e.target.value })} aria-label="Loyiha">
              <option value="">Barcha loyihalar</option>
              {projects.data?.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </SelectField>
          )}
        </div>
      </div>

      {params.period === 'custom' && (!params.date_from || !params.date_to) ? (
        <Card><Empty>Davr boshlanishi va tugashini tanlang</Empty></Card>
      ) : d.isPending ? (
        <PageLoader variant="cards" />
      ) : d.isError ? (
        <ErrorBox error={d.error} onRetry={() => d.refetch()} />
      ) : data ? (
        <div aria-busy={d.isPlaceholderData} className={cn('space-y-8 transition-opacity', d.isPlaceholderData && 'opacity-60')}>
          {/* 1. Asosiy 4 ko'rsatkich — bitta qatorda */}
          <Card className="grid grid-cols-2 gap-px overflow-hidden bg-line lg:grid-cols-4">
            <Kpi label="Yangi lidlar" value={data.leads.created} hint={data.leads.returned ? `Qaytgan: ${data.leads.returned}` : 'Tanlangan davrda'} to={leads({})} />
            <Kpi
              label="Uchrashuvlar"
              value={data.sales.meetings_booked}
              hint={`Keldi ${data.sales.meetings_held} · kelmadi ${data.sales.no_show}`}
              to={!pipeline && hasRole('office_manager', 'rop') ? '/calendar' : undefined}
            />
            <Kpi label="Sotuvlar" value={data.sales.sales} hint={realty && Number(data.sales.sold_area) ? `${Number(data.sales.sold_area)} m²` : plan ? `Reja: ${plan.sales}` : undefined} />
            <Kpi
              label="Tushum"
              value={revenue[0] ?? '0'}
              hint={[revenue.slice(1).map((r) => `+ ${r}`).join(' '), plan ? `reja ${pct(plan.revenue_pct)}` : ''].filter(Boolean).join(' · ') || undefined}
            />
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* 2. Diqqat talab qiladi — kutayotgan ishlar */}
            <section>
              <SectionTitle action={<Link to="/tasks" className="text-xs text-muted hover:text-text">Vazifalar →</Link>}>Diqqat talab qiladi</SectionTitle>
              <Card className="divide-y divide-line-soft overflow-hidden">
                <Signal
                  label="Muddati o'tgan vazifalar"
                  value={data.tasks.overdue}
                  hint={`Bugun ${data.tasks.today} · bajarildi ${data.tasks.completed}`}
                  to={leads({ task_status: 'overdue' }, false)}
                />
                <Signal label="Vazifasiz lidlar" value={data.tasks.leads_without_task} to={leads({ task_status: 'none' }, false)} />
                <Signal label="Ishlanmagan lidlar" value={data.leads.new} tone="warning" to={leads({ state: ['new'] }, false)} />
                <Signal
                  label="Javobsiz qo'ng'iroqlar"
                  value={data.calls.missed}
                  tone="warning"
                  hint={data.calls.first_response_seconds != null ? `Birinchi javob: ${Math.round(data.calls.first_response_seconds / 60)} daq` : undefined}
                  to={pipeline ? undefined : '/calls?kind=missed'}
                />
              </Card>
            </section>
            {/* 4. Reja / fakt */}
            <section>
              <SectionTitle>Oylik reja</SectionTitle>
              <Card className="space-y-4 p-4">
                {pipeline ? (
                  <Empty
                    hint="Reja bajarilishi hamma voronka bo'yicha hisoblanadi."
                    action={<Button size="sm" variant="outline" onClick={() => set({ pipeline: undefined })}>Barcha voronkalar</Button>}
                  >
                    Reja voronkalarga bo'linmaydi
                  </Empty>
                ) : plan ? (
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
                  <Empty
                    hint={isRop ? 'Reja qo\'yilsa, bajarilishi shu yerda ko\'rinadi.' : 'Reja ROP tomonidan qo\'yiladi.'}
                    action={isRop ? <Button size="sm" variant="outline" onClick={() => setPlansOpen(true)}>Reja qo'yish</Button> : undefined}
                  >
                    Bu oy uchun reja yo'q
                  </Empty>
                )}
              </Card>
            </section>
          </div>

            {/* 3. Voronka: tanlanmagan bo'lsa — voronkalar kesimi, tanlansa — uning etaplari */}
            {data.funnel.pipelines?.length ? (
              <section>
                <SectionTitle action={<span className="text-xs text-muted">Kogorta: {data.funnel.cohort} lid</span>}>Voronkalar</SectionTitle>
                <FunnelPipelines rows={data.funnel.pipelines} hrefOf={(id) => `?${new URLSearchParams([...[...sp].filter(([k]) => k !== 'pipeline'), ['pipeline', String(id)]])}`} />
              </section>
            ) : (
            <section>
              <SectionTitle action={<span className="text-xs text-muted">Kogorta: {data.funnel.cohort} lid</span>}>Voronka</SectionTitle>
              <Card className="p-4">
                <div className="space-y-1">
                  <div className="hidden gap-4 px-2 pb-1 text-xs text-muted sm:flex">
                    <span className="w-56 shrink-0">Etap</span>
                    <span className="flex-1" />
                    <span className="w-10 text-right">Soni</span>
                    <span className="w-44 text-right">Summa</span>
                    <span className="w-14 text-right">Konv.</span>
                    <span className="w-14 text-right">O'rt. kun</span>
                  </div>
                  {data.funnel.stages.map((s) => {
                    const max = Math.max(1, ...data.funnel.stages.map((x) => x.reached ?? x.count))
                    const v = s.reached ?? s.count
                    return (
                      <Link key={s.stage} to={leads({ stage: [s.stage], pipeline: data.funnel.pipeline ? String(data.funnel.pipeline) : undefined }, false)} className="flex h-8 items-center gap-4 rounded-md px-2 text-sm transition-colors hover:bg-panel-2/60">
                        <span className="flex w-32 shrink-0 items-center gap-2 truncate text-muted sm:w-56">
                          <span className="size-2 shrink-0 rounded-full" style={{ background: s.color || 'var(--color-neutral)' }} aria-hidden />
                          <span className="truncate">{s.name}</span>
                        </span>
                        <div className="h-1.5 flex-1 rounded-full bg-panel-2">
                          <div className="h-1.5 rounded-full bg-primary/80" style={{ width: `${(v / max) * 100}%`, minWidth: v ? 4 : 0 }} />
                        </div>
                        <span className="w-10 text-right font-medium tabular-nums">{s.count}</span>
                        <span className="hidden w-44 truncate text-right text-xs text-muted tabular-nums sm:block" title={revenueText(s.amount)}>{revenueText(s.amount) === '0' ? '' : revenueText(s.amount)}</span>
                        <span className="hidden w-14 text-right text-xs text-muted tabular-nums sm:block">{s.conversion != null ? pct(s.conversion) : ''}</span>
                        <span className="hidden w-14 text-right text-xs text-muted tabular-nums sm:block">{s.avg_days != null ? s.avg_days.toFixed(1) : ''}</span>
                      </Link>
                    )
                  })}
                </div>
              </Card>
            </section>
            )}

            {/* 5. Batafsil — ikkinchi darajali raqamlar tablarda */}
            <section>
              <SectionTitle>Batafsil</SectionTitle>
              <Card className="p-4 pt-3">
                <Tabs defaultValue="sources">
                  <TabsList variant="line" className="mb-2 max-w-full justify-start overflow-x-auto" aria-label="Batafsil ko'rsatkichlar">
                    <TabsTrigger value="sources" className="flex-none px-2">Manbalar</TabsTrigger>
                    <TabsTrigger value="leads" className="flex-none px-2">Lidlar</TabsTrigger>
                    <TabsTrigger value="calls" className="flex-none px-2">Qo'ng'iroqlar</TabsTrigger>
                    <TabsTrigger value="losses" className="flex-none px-2">Yo'qotishlar <span className="text-xs text-muted tabular-nums">{data.losses.total}</span></TabsTrigger>
                  </TabsList>
                  <TabsContent value="sources" className="pt-2">
                    <Bars
                      rows={data.leads.by_source.map((r) => ({
                        label: r.source || 'Manbasiz',
                        count: r.count,
                        to: r.source_id != null ? leads({ source: [r.source_id] }) : undefined,
                      }))}
                    />
                  </TabsContent>
                  <TabsContent value="leads">
                    <Facts
                      rows={[
                        { label: 'Ishda', value: data.leads.in_work, to: leads({ state: ['in_work'] }, false) },
                        { label: 'Eski (uzoq turgan)', value: data.leads.stale },
                        { label: 'Sifatli', value: data.leads.qualified },
                        { label: 'Sifatsiz', value: data.leads.unqualified },
                        { label: 'Qayta aloqa kutmoqda', value: data.leads.waiting_return },
                        { label: 'Qaytgan', value: data.leads.returned },
                        ...(realty ? [{ label: 'Bronlar', value: data.sales.bookings }] : []),
                      ]}
                    />
                  </TabsContent>
                  <TabsContent value="calls">
                    <Facts
                      rows={[
                        { label: 'Kiruvchi', value: data.calls.inbound },
                        { label: 'Chiquvchi', value: data.calls.outbound },
                        { label: 'Javob berilgan', value: data.calls.answered },
                        { label: 'Javobsiz', value: data.calls.missed },
                        { label: 'Suhbat', value: `${data.calls.talk_minutes} daq` },
                        {
                          label: 'Birinchi javob',
                          value: data.calls.first_response_seconds != null ? `${Math.round(data.calls.first_response_seconds / 60)} daq` : '—',
                        },
                      ]}
                    />
                    {pipeline && <p className="pt-3 text-xs text-muted">Lidga bog'lanmagan qo'ng'iroqlar kirmaydi</p>}
                  </TabsContent>
                  <TabsContent value="losses" className="pt-2">
                    <div className="grid gap-6 md:grid-cols-2">
                      <div>
                        <h3 className="mb-3 text-xs font-medium text-muted">Sabablar</h3>
                        <Bars rows={data.losses.by_reason.map((r) => ({ label: r.reason || 'Sababsiz', count: r.count }))} />
                      </div>
                      <div>
                        <h3 className="mb-3 text-xs font-medium text-muted">Qaysi etapda</h3>
                        <Bars rows={data.losses.by_stage.map((r) => ({ label: r.stage, count: r.count }))} />
                        {!!data.funnel.pipelines?.length && data.losses.total > 0 && <p className="pt-3 text-xs text-muted">Bir xil nomli etaplar birga hisoblangan</p>}
                      </div>
                    </div>
                  </TabsContent>
                </Tabs>
              </Card>
            </section>

          {isRop && staff.data && <StaffTable rows={staff.data} onPick={(u) => set({ user: String(u) })} />}
        </div>
      ) : null}
      {plansOpen && <PlansDialog onClose={() => setPlansOpen(false)} />}
    </div>
  )
}
