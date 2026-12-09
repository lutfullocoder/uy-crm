import { useReport, type ReportParams } from '../../api/reports'
import { ErrorBox, Skeleton } from '../../components/ui'
import { CountBars, Section, Stat, Table } from './common'

export function LossesTab({ params }: { params: ReportParams }) {
  const r = useReport('losses', params)
  const d = r.data
  if (r.isError) return <ErrorBox error={r.error} onRetry={() => r.refetch()} />
  if (!d) return <Skeleton lines={6} />
  const top = d.by_reason[0]
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Yo'qotilgan lidlar" value={d.total} />
        <Stat label="Asosiy sabab" value={top?.reason ?? '—'} hint={top ? `${top.count} ta` : undefined} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Sabablar">
          <CountBars rows={d.by_reason.map((x) => ({ label: x.reason, count: x.count }))} />
        </Section>
        <Section title="Qaysi etapdan chiqib ketdi">
          <CountBars rows={d.by_stage.map((x) => ({ label: x.stage, count: x.count }))} />
        </Section>
        <Section title="Xodimlar">
          <CountBars rows={d.by_user.map((x) => ({ label: x.name, count: x.count }))} />
        </Section>
        <Section title="Manbalar">
          <CountBars rows={d.by_source.map((x) => ({ label: x.source, count: x.count }))} />
        </Section>
      </div>
      <Section title="Sabab × etap">
        <Table
          cols={[
            { label: 'Etap', render: (x) => x.stage },
            { label: 'Sabab', render: (x) => x.reason },
            { label: 'Soni', render: (x) => x.count, num: true },
          ]}
          rows={d.matrix}
          rowKey={(x) => `${x.stage}|${x.reason}`}
          minWidth={420}
        />
      </Section>
    </div>
  )
}
