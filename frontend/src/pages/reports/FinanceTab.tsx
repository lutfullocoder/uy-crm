import { Link } from 'react-router'
import { PAYMENT_METHODS } from '../../api/contracts'
import { useReport, type ReportParams } from '../../api/reports'
import { ErrorBox } from '../../components/ui'
import { dateOnly, money } from '../../lib/format'
import { Busy, Money, Section, Stat, StatGrid, Table, TabSkeleton } from './common'

const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr']
const monthName = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`

export function FinanceTab({ params }: { params: ReportParams }) {
  const r = useReport('finance', params)
  const d = r.data
  if (r.isError) return <ErrorBox error={r.error} onRetry={() => r.refetch()} />
  if (!d) return <TabSkeleton />
  const s = d.summary
  const aging = Object.entries(d.aging).map(([bucket, amount]) => ({ bucket, amount }))
  return (
    <Busy busy={r.isPlaceholderData}>
      <StatGrid className="grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        <Stat label="Tushum" value={<Money value={s.received} />} hint="Tasdiqlangan to'lovlar" />
        <Stat label="Kutilgan" value={<Money value={s.expected} />} hint="Davrda muddati keladigan" />
        <Stat label="Muddati o'tgan qarz" value={<Money value={s.overdue} />} tone={Object.keys(s.overdue).length ? 'red' : undefined} hint={`${s.debtors} shartnoma`} />
        <Stat label="Imzolangan shartnomalar" value={s.contracts_signed} />
        <Stat label="Tasdiq kutmoqda" value={s.pending_approval} hint="To'lovlar" />
      </StatGrid>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Qarz yoshi (kechikkan kun)">
          <Table
            label="Qarz yoshi"
            cols={[
              { label: 'Kechikish', render: (x) => `${x.bucket} kun` },
              { label: 'Qarz', render: (x) => <Money value={x.amount} />, num: true },
            ]}
            rows={aging}
            rowKey={(x) => x.bucket}
            empty="Muddati o'tgan qarz yo'q"
            minWidth={320}
          />
        </Section>
        <Section title="Tushum oylar bo'yicha">
          <Table
            label="Tushum oylar bo'yicha"
            cols={[
              { label: 'Oy', render: (x) => monthName(x.month) },
              { label: 'Summa', render: (x) => money(x.amount, x.currency), num: true },
            ]}
            rows={d.received_by_month}
            rowKey={(x) => `${x.month}|${x.currency}`}
            empty="Davrda tasdiqlangan to'lov yo'q"
            hint="To'lovlar Shartnomalar bo'limida tasdiqlangach shu yerda ko'rinadi."
            minWidth={320}
          />
        </Section>
        <Section title="To'lov usuli">
          <Table
            label="Tushum to'lov usuli bo'yicha"
            cols={[
              { label: 'Usul', render: (x) => PAYMENT_METHODS[x.method] ?? x.method },
              { label: 'Summa', render: (x) => money(x.amount, x.currency), num: true },
            ]}
            rows={d.received_by_method}
            rowKey={(x) => `${x.method}|${x.currency}`}
            empty="Davrda tasdiqlangan to'lov yo'q"
            hint="To'lovlar Shartnomalar bo'limida tasdiqlangach shu yerda ko'rinadi."
            minWidth={320}
          />
        </Section>
      </div>
      <Section title="Qarzdorlar" aside={<span className="text-xs text-muted">Eng uzoq kechikkan birinchi</span>}>
        <Table
          label="Qarzdorlar"
          cols={[
            { label: 'Shartnoma', render: (x) => <Link className="text-primary-text hover:underline" to={`/contracts?open=${x.contract}`}>{x.number}</Link> },
            { label: 'Mijoz', render: (x) => <Link className="text-primary-text hover:underline" to={`/leads/${x.lead}`}>{x.client}</Link> },
            { label: 'Ofis menejeri', render: (x) => x.office_manager || '—' },
            { label: 'Qarz', render: (x) => money(x.overdue_amount, x.currency), num: true },
            { label: "To'lovlar", render: (x) => x.overdue_items, num: true },
            { label: 'Eng eski muddat', render: (x) => dateOnly(x.oldest_due), num: true },
            { label: 'Kechikish', render: (x) => <span className="font-medium text-danger-text">{x.days_overdue} kun</span>, num: true },
          ]}
          rows={d.debtors}
          rowKey={(x) => x.contract}
          empty="Muddati o'tgan qarz yo'q"
          minWidth={860}
        />
      </Section>
    </Busy>
  )
}
