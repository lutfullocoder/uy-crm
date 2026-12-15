import { useReport, type ReportParams } from '../../api/reports'
import type { ForecastReport } from '../../api/types'
import { ErrorBox, StageBadge } from '../../components/ui'
import { pct } from '../dashboard/format'
import { Busy, Money, Section, Stat, StatGrid, Table, TabSkeleton } from './common'

type Row = ForecastReport['stages'][number]

/** Namuna kichik bo'lsa ehtimolga ishonib bo'lmaydi — ogohlantiramiz. */
const SMALL_SAMPLE = 10

function Probability({ x }: { x: Row }) {
  if (!x.stage) return null
  if (x.sample === 0) return <span className="text-muted" title="Tarixda bu etapdan yopilgan lid yo'q">—</span>
  const small = x.sample < SMALL_SAMPLE
  return (
    <>
      {pct(x.probability)}
      <span className={`ml-1 text-xs ${small ? 'font-medium text-warning-text' : 'text-muted'}`}>({x.won}/{x.sample})</span>
    </>
  )
}

export function ForecastTab({ params }: { params: ReportParams }) {
  const r = useReport('forecast', params)
  const d = r.data
  if (r.isError) return <ErrorBox error={r.error} onRetry={() => r.refetch()} />
  if (!d) return <TabSkeleton />
  const leads = d.stages.reduce((s, x) => s + x.leads, 0)
  const withAmount = d.stages.reduce((s, x) => s + x.leads_with_amount, 0)
  const total = { name: 'Jami', amount: d.total_amount, expected: d.total_expected, leads, leads_with_amount: withAmount } as Row
  return (
    <Busy busy={r.isPlaceholderData}>
      <StatGrid className="grid-cols-2 md:grid-cols-3">
        <Stat label="Voronkadagi summa" value={<Money value={d.total_amount} />} hint={`${leads} ochiq lid, ${withAmount} tasida summa bor`} />
        <Stat label="Kutilgan sotuv" value={<Money value={d.total_expected} />} hint="Summa × ehtimol" />
        <Stat label="Tarix" value={d.closed_sample} hint={`So'nggi ${d.history_days} kunda yopilgan lidlar`} />
      </StatGrid>
      <Section title="Etaplar bo'yicha">
        <Table<Row>
          label="Prognoz jadvali"
          cols={[
            { label: 'Etap', render: (x) => (x.stage ? <StageBadge name={x.name} color={x.color} /> : x.name) },
            { label: 'Ochiq lidlar', render: (x) => x.leads, num: true },
            { label: 'Summasi bor', render: (x) => x.leads_with_amount, num: true },
            { label: 'Summa', render: (x) => <Money value={x.amount} />, num: true },
            { label: 'Sotuvga yetish ehtimoli', render: (x) => <Probability x={x} />, num: true },
            { label: 'Kutilgan sotuv', render: (x) => <Money value={x.expected} />, num: true },
          ]}
          rows={d.stages}
          rowKey={(x) => x.stage}
          foot={total}
          empty="Ochiq etaplarda lid yo'q"
          minWidth={820}
        />
      </Section>
      <div className="max-w-prose space-y-1 text-xs text-muted">
        <p>
          <span className="font-medium text-text">Ehtimol qanday hisoblanadi:</span> so'nggi {d.history_days} kunda yopilgan lidlardan shu etapga
          yetganlarning qanchasi sotib olgani. Qavsda — sotib olgan / jami.
        </p>
        <p>
          <span className="font-medium text-warning-text">Sariq</span> qavs — tarix {SMALL_SAMPLE} tadan kam, raqamga hali ishonib bo'lmaydi.
          «—» — tarixda bu etapdan yopilgan lid yo'q. Summasi kiritilmagan lidlar kutilgan sotuvga kirmaydi.
        </p>
      </div>
    </Busy>
  )
}
