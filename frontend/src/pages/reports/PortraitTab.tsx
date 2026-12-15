import { Link } from 'react-router'
import { leadsUrl, useReport, type ReportParams } from '../../api/reports'
import type { PortraitField } from '../../api/types'
import { ErrorBox } from '../../components/ui'
import { money } from '../../lib/format'
import { Busy, CountBars, Money, Section, Stat, StatGrid, TabSkeleton, Toggle } from './common'
import type { Who } from './types'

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
      ) : (
        <CountBars rows={f.values} />
      )}
    </Section>
  )
}

const filledField = (f: PortraitField) => f.filled > 0

export function PortraitTab({ params, set, who }: { params: ReportParams; set: (patch: Record<string, string | undefined>) => void; who?: Who }) {
  const r = useReport('portrait', params)
  const buyers = params.basis === 'buyers'
  const d = r.data
  const filled = d?.fields.filter(filledField) ?? []
  const unfilled = d?.fields.filter((f) => !filledField(f)) ?? []
  return (
    <div className="space-y-4">
      <Toggle
        label="Kimlar"
        value={buyers ? 'buyers' : 'leads'}
        options={[['leads', 'Kelgan lidlar'], ['buyers', 'Sotib olganlar']]}
        onChange={(v) => set({ basis: v === 'buyers' ? v : undefined })}
      />
      {r.isError && <ErrorBox error={r.error} onRetry={() => r.refetch()} />}
      {r.isPending && <TabSkeleton />}
      {d && (
        <Busy busy={r.isPlaceholderData}>
          <StatGrid className="grid-cols-2 md:grid-cols-4">
            <Stat label={buyers ? 'Sotib olganlar' : 'Lidlar'} value={d.count} to={buyers ? undefined : leadsUrl(params, {}, who)} />
            {d.apartments && (
              <>
                <Stat label="Sotuvlar" value={d.apartments.sales} />
                <Stat label="O'rtacha maydon" value={d.apartments.avg_area ? `${Number(d.apartments.avg_area)} m²` : '—'} />
                <Stat label="O'rtacha narx" value={<Money value={d.apartments.avg_price} />} />
              </>
            )}
          </StatGrid>
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="Manba">
              <CountBars rows={d.by_source} />
            </Section>
            {d.apartments && (
              <Section title="Xonalar soni">
                <CountBars rows={d.apartments.by_rooms} />
              </Section>
            )}
            {filled.map((f) => (
              <FieldCard key={f.field} f={f} />
            ))}
          </div>
          {unfilled.length > 0 && (
            <p className="text-sm text-muted">
              Hech kimda to'ldirilmagan: {unfilled.map((f) => f.name).join(', ')}.
            </p>
          )}
          {!d.fields.length && (
            <p className="max-w-prose text-sm text-muted">
              Portret qo'shimcha maydonlardan tuziladi (ro'yxat, belgi, son).{' '}
              <Link to="/settings?tab=fields" className="text-primary-text hover:underline">Sozlamalar → Maydonlar</Link> bo'limida qo'shing.
            </p>
          )}
        </Busy>
      )}
    </div>
  )
}
