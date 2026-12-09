import { useReport, type ReportParams } from '../../api/reports'
import type { ForecastReport } from '../../api/types'
import { ErrorBox, Skeleton, StageBadge } from '../../components/ui'
import { pct } from '../dashboard/format'
import { Money, Section, Stat, Table } from './common'

type Row = ForecastReport['stages'][number]

/** Namuna kichik bo'lsa ehtimolga ishonib bo'lmaydi — ogohlantiramiz. */
const SMALL_SAMPLE = 10

export function ForecastTab({ params }: { params: ReportParams }) {
  const r = useReport('forecast', params)
  const d = r.data
  if (r.isError) return <ErrorBox error={r.error} onRetry={() => r.refetch()} />
  if (!d) return <Skeleton lines={6} />
  const total = { name: 'Jami', amount: d.total_amount, expected: d.total_expected, leads: d.stages.reduce((s, x) => s + x.leads, 0) } as Row
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Stat label="Voronkadagi summa" value={<Money value={d.total_amount} />} hint={`${total.leads} ochiq lid`} />
        <Stat label="Kutilgan sotuv" value={<Money value={d.total_expected} />} hint="Summa × ehtimol" />
        <Stat label="Tarix" value={d.closed_sample} hint={`So'nggi ${d.history_days} kunda yopilgan lidlar`} />
      </div>
      <Section title="Etaplar bo'yicha">
        <Table<Row>
          cols={[
            { label: 'Etap', render: (x) => (x.stage ? <StageBadge name={x.name} color={x.color} /> : x.name) },
            { label: 'Ochiq lidlar', render: (x) => (x.stage ? `${x.leads} (summasi bor: ${x.leads_with_amount})` : x.leads), num: true },
            { label: 'Summa', render: (x) => <Money value={x.amount} />, num: true },
            {
              label: 'Sotuvga yetish ehtimoli',
              render: (x) =>
                x.stage ? (
                  <span title={`Tarixda ${x.sample} ta lid shu etapga yetib yopilgan, ${x.won} tasi sotib olgan`}>
                    {pct(x.probability)}
                    <span className={`ml-1 text-xs ${x.sample < SMALL_SAMPLE ? 'text-warning' : 'text-muted'}`}>({x.won}/{x.sample})</span>
                  </span>
                ) : (
                  ''
                ),
              num: true,
            },
            { label: 'Kutilgan sotuv', render: (x) => <Money value={x.expected} />, num: true },
          ]}
          rows={d.stages}
          rowKey={(x) => x.stage}
          foot={total}
          minWidth={760}
        />
      </Section>
      <p className="text-xs text-muted">
        Ehtimol — so'nggi {d.history_days} kunda yopilgan lidlardan: shu etapga yetganlarning qanchasi sotib olgan. Qavsda: sotib olgan / jami.
        {` ${SMALL_SAMPLE} tadan kam bo'lsa raqam sariq — unga hali ishonib bo'lmaydi.`} Summasi kiritilmagan lidlar hisobga kirmaydi.
      </p>
    </div>
  )
}
