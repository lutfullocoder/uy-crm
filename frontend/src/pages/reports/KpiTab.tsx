import { Link } from 'react-router'
import { leadsUrl, useReport, type ReportParams } from '../../api/reports'
import type { KpiRow } from '../../api/types'
import { ErrorBox } from '../../components/ui'
import { money, ROLE_LABELS } from '../../lib/format'
import { moneyMap, pct } from '../dashboard/format'
import { Busy, LeadsLink, Money, Section, Table, TabSkeleton } from './common'
import { useRealtyEnabled } from '../../api/config'

function PlanCell({ fact, plan, percent }: { fact: string | number; plan: string | number | null | undefined; percent: number | null | undefined }) {
  if (plan == null) return <>{fact}</>
  const done = (percent ?? 0) >= 100
  return (
    <>
      {fact} <span className="text-xs text-muted">/ {plan}</span>{' '}
      <span className={`text-xs font-medium ${done ? 'text-success-text' : 'text-primary-text'}`}>{pct(percent)}</span>
    </>
  )
}

export function KpiTab({ params }: { params: ReportParams }) {
  const realty = useRealtyEnabled()
  const r = useReport('kpi', params)
  if (r.isError) return <ErrorBox error={r.error} onRetry={() => r.refetch()} />
  if (!r.data) return <TabSkeleton />
  const dash = (u: number) => {
    const q = new URLSearchParams({ period: params.period, user: String(u) })
    if (params.pipeline) q.set('pipeline', params.pipeline)
    if (params.date_from) q.set('date_from', params.date_from)
    if (params.date_to) q.set('date_to', params.date_to)
    return `/?${q}`
  }
  return (
    <Busy busy={r.isPlaceholderData}>
      <Section title="Xodimlar: reja va fakt">
        <Table<KpiRow>
          label="Xodimlar KPI jadvali"
          cols={[
            {
              label: 'Xodim',
              render: (x) => (
                <Link to={dash(x.user)} className="block text-primary-text hover:underline">
                  <div className="font-medium">{x.name}</div>
                  <div className="text-xs text-muted">{ROLE_LABELS[x.role] ?? x.role}</div>
                </Link>
              ),
            },
            {
              label: 'Lidlar',
              render: (x) => (
                <LeadsLink to={leadsUrl(params, {}, { id: x.user, role: x.role })} label={`${x.name}: ${x.leads} ta lid`}>
                  {x.leads}
                </LeadsLink>
              ),
              num: true,
            },
            { label: "Qo'ng'iroq (chiq./javob)", render: (x) => `${x.calls_outbound} / ${x.calls_answered}`, num: true },
            { label: 'Suhbat', render: (x) => `${x.talk_minutes} daq`, num: true },
            { label: 'Uchrashuv', render: (x) => <PlanCell fact={x.meetings} plan={x.plan_meetings} percent={x.meetings_pct} />, num: true },
            ...(realty ? [{ label: 'Bron', render: (x: KpiRow) => x.bookings, num: true }] : []),
            { label: 'Sotuv', render: (x) => <PlanCell fact={x.sales} plan={x.plan_sales} percent={x.plan_pct} />, num: true },
            {
              label: 'Summa',
              render: (x) =>
                x.plan_revenue != null ? (
                  <PlanCell fact={moneyMap(x.revenue)} plan={money(x.plan_revenue, x.plan_currency ?? undefined)} percent={x.revenue_pct} />
                ) : (
                  <Money value={x.revenue} />
                ),
              num: true,
            },
            { label: 'Konversiya', render: (x) => pct(x.conversion), num: true },
            { label: "Muddati o'tgan", render: (x) => <span className={x.overdue_tasks ? 'font-medium text-danger-text' : ''}>{x.overdue_tasks}</span>, num: true },
          ]}
          rows={r.data}
          rowKey={(x) => x.user}
          empty="Faol operator yoki ofis menejeri yo'q"
          hint="Sozlamalar → Foydalanuvchilar bo'limida xodim qo'shing."
          minWidth={1120}
        />
      </Section>
      <p className="max-w-prose text-xs text-muted">
        {params.pipeline
          ? "Voronka tanlangan: reja voronkalarga bo'linmaydi, shuning uchun ko'rsatilmaydi."
          : "Reja faqat davr bitta oy ichida bo'lsa ko'rinadi (ish stolidagi «Rejalar» tugmasi)."}{' '}
        Operator uchun uchrashuv — u belgilagan, ofis menejeri uchun — o'tkazilgan uchrashuvlar.
        Xodim ismini bossangiz uning ish stoli, lidlar sonini bossangiz — lidlari ro'yxati ochiladi.
      </p>
    </Busy>
  )
}
