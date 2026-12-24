import { Wallet } from 'lucide-react'
import { useState } from 'react'
import { leadsUrl, useReport, type ReportParams } from '../../api/reports'
import type { MarketingRow } from '../../api/types'
import { ErrorBox } from '../../components/ui'
import { moneyMap, pct } from '../dashboard/format'
import { AdSpendDialog } from './AdSpendDialog'
import { Busy, LeadsLink, Money, Section, Stat, StatGrid, Table, TabSkeleton, Toggle, type Col } from './common'
import type { Who } from './types'
import { Button } from '@/components/ui/button'

type Row = Omit<MarketingRow, 'source_id' | 'source' | 'campaign'> & { source?: string; source_id?: number | null; campaign?: string | null }

export function MarketingTab({ params, set, who }: { params: ReportParams; set: (patch: Record<string, string | undefined>) => void; who?: Who }) {
  const r = useReport('marketing', params)
  const [spendOpen, setSpendOpen] = useState(false)
  const byCampaign = params.group_by === 'campaign'
  const d = r.data
  // Lidlar ro'yxatida kampaniya filtri yo'q — havola faqat manba bo'yicha guruhlashda (son mos kelishi uchun).
  const link = (x: Row, extra: Record<string, string> = {}) =>
    !byCampaign && x.source && x.source_id ? leadsUrl(params, { source: x.source_id, ...extra }, who) : undefined

  const cols: Col<Row>[] = [
    { label: 'Manba', render: (x) => x.source ?? 'Jami' },
    ...(byCampaign ? [{ label: 'Kampaniya', render: (x: Row) => (x.source ? x.campaign || '—' : '') }] : []),
    { label: 'Lidlar', render: (x) => <LeadsLink to={link(x)}>{x.leads}</LeadsLink>, num: true },
    { label: 'Sifatli', render: (x) => <LeadsLink to={link(x, { quality: 'qualified' })}>{x.qualified}</LeadsLink>, num: true },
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
        <Button variant="outline" className="ml-auto" onClick={() => setSpendOpen(true)}>
          <Wallet size={16} /> Reklama xarajati
        </Button>
      </div>
      {r.isError && <ErrorBox error={r.error} onRetry={() => r.refetch()} />}
      {r.isPending && <TabSkeleton />}
      {d && (
        <Busy busy={r.isPlaceholderData}>
          <StatGrid className="grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
            <Stat label="Lidlar" value={d.total.leads} hint={`Sifatsiz: ${d.total.unqualified}`} to={leadsUrl(params, {}, who)} />
            <Stat label="Sifatli" value={d.total.qualified} hint={pct(d.total.leads ? (d.total.qualified * 100) / d.total.leads : null)} to={leadsUrl(params, { quality: 'qualified' }, who)} />
            <Stat label="Uchrashuvga keldi" value={d.total.meetings} />
            <Stat label="Sotuv" value={d.total.sales} hint={`Konversiya ${pct(d.total.conversion)}`} />
            <Stat label="Xarajat" value={<Money value={d.total.spend} />} />
            <Stat label="Lid narxi" value={<Money value={d.total.cost_per_lead} />} hint={`Sotuv narxi: ${moneyMap(d.total.cost_per_sale)}`} />
          </StatGrid>
          <Section title={byCampaign ? "Manba va kampaniya bo'yicha" : "Manba bo'yicha"}>
            <Table
              label="Marketing jadvali"
              cols={cols}
              rows={d.rows as Row[]}
              rowKey={(x) => `${x.source}|${x.campaign ?? ''}`}
              foot={d.rows.length > 1 ? (d.total as Row) : undefined}
              empty="Davrda lid ham, xarajat ham yo'q"
              hint="Davrni kengaytiring yoki «Reklama xarajati» orqali oylik summani kiriting."
              minWidth={byCampaign ? 1180 : 1060}
            />
          </Section>
          <p className="max-w-prose text-xs text-muted">
            Davrda kelgan lidlar keyin nimaga aylangani ko'rsatiladi (uchrashuv va sotuv davrdan keyin bo'lsa ham hisoblanadi).
            {d.spend_included
              ? " Xarajat oy bo'yicha kiritiladi; davr oyni qisman qamrasa — kunlar ulushida olinadi."
              : params.pipeline
                ? " Voronka tanlangan: reklama xarajati voronkalarga bo'linmaydi, shuning uchun narxlar ko'rsatilmaydi."
                : " Xodim tanlangan: reklama xarajati xodimlarga bo'linmaydi, shuning uchun narxlar ko'rsatilmaydi."}
          </p>
        </Busy>
      )}
      {spendOpen && <AdSpendDialog onClose={() => setSpendOpen(false)} />}
    </div>
  )
}
