import { Wallet } from 'lucide-react'
import { useState } from 'react'
import { useReport, type ReportParams } from '../../api/reports'
import type { MarketingRow } from '../../api/types'
import { ErrorBox, Skeleton } from '../../components/ui'
import { moneyMap, pct } from '../dashboard/format'
import { AdSpendDialog } from './AdSpendDialog'
import { Money, Section, Stat, Table, Toggle, type Col } from './common'

type Row = Omit<MarketingRow, 'source_id' | 'source' | 'campaign'> & { source?: string; campaign?: string | null }

export function MarketingTab({ params, set }: { params: ReportParams; set: (patch: Record<string, string | undefined>) => void }) {
  const r = useReport('marketing', params)
  const [spendOpen, setSpendOpen] = useState(false)
  const byCampaign = params.group_by === 'campaign'
  const d = r.data

  const cols: Col<Row>[] = [
    { label: 'Manba', render: (x) => x.source ?? 'Jami' },
    ...(byCampaign ? [{ label: 'Kampaniya', render: (x: Row) => (x.source ? x.campaign || '—' : '') }] : []),
    { label: 'Lidlar', render: (x) => x.leads, num: true },
    { label: 'Sifatli', render: (x) => x.qualified, num: true },
    { label: 'Uchrashuv', render: (x) => x.meetings, num: true },
    { label: 'Sotuv', render: (x) => x.sales, num: true },
    { label: 'Konversiya', render: (x) => pct(x.conversion), num: true },
    { label: 'Sotuv summasi', render: (x) => <Money value={x.revenue} />, num: true },
    { label: 'Xarajat', render: (x) => <Money value={x.spend} />, num: true },
    { label: 'Lid narxi', render: (x) => <Money value={x.cost_per_lead} />, num: true },
    { label: 'Sifatli lid narxi', render: (x) => <Money value={x.cost_per_qualified} />, num: true },
    { label: 'Sotuv narxi', render: (x) => <Money value={x.cost_per_sale} />, num: true },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Toggle
          label="Guruhlash"
          value={byCampaign ? 'campaign' : 'source'}
          options={[['source', 'Manba'], ['campaign', 'Manba + kampaniya']]}
          onChange={(v) => set({ group_by: v === 'campaign' ? v : undefined })}
        />
        <button className="btn-outline ml-auto" onClick={() => setSpendOpen(true)}>
          <Wallet size={16} /> Reklama xarajati
        </button>
      </div>
      {r.isError && <ErrorBox error={r.error} onRetry={() => r.refetch()} />}
      {r.isPending && <Skeleton lines={6} />}
      {d && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
            <Stat label="Lidlar" value={d.total.leads} hint={`Sifatsiz: ${d.total.unqualified}`} />
            <Stat label="Sifatli" value={d.total.qualified} hint={pct(d.total.leads ? (d.total.qualified * 100) / d.total.leads : null)} />
            <Stat label="Uchrashuvga keldi" value={d.total.meetings} />
            <Stat label="Sotuv" value={d.total.sales} hint={`Konversiya ${pct(d.total.conversion)}`} />
            <Stat label="Xarajat" value={<Money value={d.total.spend} />} />
            <Stat label="Lid narxi" value={<Money value={d.total.cost_per_lead} />} hint={`Sotuv narxi: ${moneyMap(d.total.cost_per_sale)}`} />
          </div>
          <Section title={byCampaign ? "Manba va kampaniya bo'yicha" : "Manba bo'yicha"}>
            <Table
              cols={cols}
              rows={d.rows as Row[]}
              rowKey={(x) => `${x.source}|${x.campaign ?? ''}`}
              foot={d.rows.length > 1 ? (d.total as Row) : undefined}
              empty="Davrda lid ham, xarajat ham yo'q"
              minWidth={byCampaign ? 1180 : 1060}
            />
          </Section>
          <p className="text-xs text-muted">
            Davrda kelgan lidlar keyin nimaga aylangani ko'rsatiladi (uchrashuv va sotuv davrdan keyin bo'lsa ham hisoblanadi).
            {d.spend_included
              ? " Xarajat oy bo'yicha kiritiladi; davr oyni qisman qamrasa — kunlar ulushida olinadi."
              : " Xodim tanlangan: reklama xarajati xodimlarga bo'linmaydi, shuning uchun narxlar ko'rsatilmaydi."}
          </p>
        </>
      )}
      {spendOpen && <AdSpendDialog onClose={() => setSpendOpen(false)} />}
    </div>
  )
}
