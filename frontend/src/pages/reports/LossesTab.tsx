import { useReport, type ReportParams } from '../../api/reports'
import { Empty, ErrorBox } from '../../components/ui'
import { Busy, CountBars, Section, Stat, Table, TabSkeleton } from './common'

export function LossesTab({ params }: { params: ReportParams }) {
  const r = useReport('losses', params)
  const d = r.data
  if (r.isError) return <ErrorBox error={r.error} onRetry={() => r.refetch()} />
  if (!d) return <TabSkeleton />
  if (d.total === 0) {
    return (
      <Busy busy={r.isPlaceholderData}>
        <Empty hint="Davrni kengaytirib ko'ring. Lid «Yo'qotildi» etapiga sabab bilan o'tkazilganda shu yerda hisoblanadi.">
          Davrda yo'qotilgan lid yo'q
        </Empty>
      </Busy>
    )
  }
  const top = d.by_reason[0]
  return (
    <Busy busy={r.isPlaceholderData}>
      <div className="grid gap-4 md:grid-cols-2">
        <Stat label="Yo'qotilgan lidlar" value={d.total} />
        <Stat label="Asosiy sabab" value={top?.reason ?? '—'} hint={top ? `${top.count} ta, ${Math.round((top.count * 100) / d.total)}%` : undefined} />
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
          label="Sabab va etap jadvali"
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
    </Busy>
  )
}
