import { useReport, type ReportParams } from '../../api/reports'
import type { PortraitField } from '../../api/types'
import { Empty, ErrorBox, Skeleton } from '../../components/ui'
import { money } from '../../lib/format'
import { Money, CountBars, Section, Stat, Toggle } from './common'

function FieldCard({ f }: { f: PortraitField }) {
  const aside = <span className="text-xs text-muted">To'ldirilgan: {f.filled} · bo'sh: {f.empty}</span>
  return (
    <Section title={f.name} aside={aside}>
      {f.stats ? (
        <dl className="grid grid-cols-2 gap-2 text-sm tabular-nums sm:grid-cols-4">
          {([['Eng kam', f.stats.min], ["O'rtacha", f.stats.avg], ['Mediana', f.stats.median], ["Eng ko'p", f.stats.max]] as const).map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="font-medium">{money(v)}</dd>
            </div>
          ))}
        </dl>
      ) : f.field_type === 'number' ? (
        <Empty>Hech kimda to'ldirilmagan</Empty>
      ) : (
        <CountBars rows={f.values} empty="Hech kimda to'ldirilmagan" />
      )}
    </Section>
  )
}

export function PortraitTab({ params, set }: { params: ReportParams; set: (patch: Record<string, string | undefined>) => void }) {
  const r = useReport('portrait', params)
  const buyers = params.basis === 'buyers'
  const d = r.data
  return (
    <div className="space-y-4">
      <Toggle
        label="Kimlar"
        value={buyers ? 'buyers' : 'leads'}
        options={[['leads', 'Kelgan lidlar'], ['buyers', 'Sotib olganlar']]}
        onChange={(v) => set({ basis: v === 'buyers' ? v : undefined })}
      />
      {r.isError && <ErrorBox error={r.error} onRetry={() => r.refetch()} />}
      {r.isPending && <Skeleton lines={6} />}
      {d && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Stat label={buyers ? 'Sotib olganlar' : 'Lidlar'} value={d.count} />
            {d.apartments && (
              <>
                <Stat label="Sotuvlar" value={d.apartments.sales} />
                <Stat label="O'rtacha maydon" value={d.apartments.avg_area ? `${Number(d.apartments.avg_area)} m²` : '—'} />
                <Stat label="O'rtacha narx" value={<Money value={d.apartments.avg_price} />} />
              </>
            )}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="Manba">
              <CountBars rows={d.by_source} />
            </Section>
            {d.apartments && (
              <Section title="Xonalar soni">
                <CountBars rows={d.apartments.by_rooms} />
              </Section>
            )}
            {d.fields.map((f) => (
              <FieldCard key={f.field} f={f} />
            ))}
          </div>
          {!d.fields.length && (
            <p className="text-xs text-muted">Portret qo'shimcha maydonlardan tuziladi (ro'yxat, belgi, son). Ularni Sozlamalar → Maydonlar bo'limida qo'shing.</p>
          )}
        </>
      )}
    </div>
  )
}
