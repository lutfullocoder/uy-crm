import { lostLeadsUrl, useReport, type ReportParams } from '../../api/reports'
import { Empty, ErrorBox } from '../../components/ui'
import { Busy, CountBars, Section, Stat, StatGrid, Table, TabSkeleton } from './common'
import type { Who } from './types'
import { usePipelineChoice } from '../../lib/pipelineChoice'

export function LossesTab({ params, who }: { params: ReportParams; who?: Who }) {
  const r = useReport('losses', params)
  const d = r.data
  const many = usePipelineChoice(null).pipelines.length > 1 && !params.pipeline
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
      <StatGrid className="md:grid-cols-2">
        <Stat label="Yo'qotilgan lidlar" value={d.total} to={lostLeadsUrl(params, {}, who)} />
        <Stat label="Asosiy sabab" value={top?.reason ?? '—'} hint={top ? `${top.count} ta, ${Math.round((top.count * 100) / d.total)}%` : undefined} />
      </StatGrid>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Sabablar">
          <CountBars rows={d.by_reason.map((x) => ({ label: x.reason, count: x.count, to: x.reason_id ? lostLeadsUrl(params, { loss_reason: x.reason_id }, who) : undefined }))} />
        </Section>
        <Section title="Qaysi etapdan chiqib ketdi">
          <CountBars rows={d.by_stage.map((x) => ({ label: x.stage, count: x.count }))} />
          {many && <p className="pt-3 text-xs text-muted">Bir xil nomli etaplar birga hisoblangan</p>}
        </Section>
        <Section title="Xodimlar">
          <CountBars rows={d.by_user.map((x) => ({ label: x.name, count: x.count, to: x.user ? lostLeadsUrl(params, { responsible: x.user }) : undefined }))} />
        </Section>
        <Section title="Manbalar">
          <CountBars rows={d.by_source.map((x) => ({ label: x.source, count: x.count, to: x.source_id ? lostLeadsUrl(params, { source: x.source_id }, who) : undefined }))} />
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
