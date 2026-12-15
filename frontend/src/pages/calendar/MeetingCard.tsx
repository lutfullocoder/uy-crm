import { Clock, Phone, User } from 'lucide-react'
import { Link } from 'react-router'
import type { Meeting } from '../../api/types'
import { MeetingActions } from '../../components/MeetingActions'
import { dateTime, phone } from '../../lib/format'
import { hhmm } from '../../lib/dates'
import { MEETING_STATUS } from '../../lib/meetings'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

/** Kalendardagi uchrashuv: neytral karta, chap chetida holat rangi. */
/** `compact` — haftalik ustun uchun: faqat boshlanish vaqti va holat nuqtasi. */
export function MeetingChip({ m, onClick, showOm = false, compact = false }: { m: Meeting; onClick: () => void; showOm?: boolean; compact?: boolean }) {
  const st = MEETING_STATUS[m.status ?? 'scheduled'] ?? MEETING_STATUS.scheduled
  const cancelled = m.status === 'cancelled'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${hhmm(m.starts_at)}, ${m.lead.contact_name || `Lid #${m.lead.id}`}, ${st.label}`}
      className={cn(
        'w-full rounded-md border border-l-[3px] border-line bg-panel px-2 py-1.5 text-left text-xs shadow-xs transition-colors duration-150 hover:border-input focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none',
        st.edge,
        cancelled && 'opacity-60',
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="font-medium text-text tabular-nums">{compact ? hhmm(m.starts_at) : `${hhmm(m.starts_at)}–${hhmm(m.ends_at)}`}</span>
        {compact ? (
          <span className={cn('size-1.5 shrink-0 rounded-full', st.dot)} title={st.label} aria-hidden />
        ) : (
          <span className="truncate text-muted">{st.label}</span>
        )}
      </div>
      <div className={cn('mt-0.5 truncate text-text', cancelled && 'line-through')}>{m.lead.contact_name || `Lid #${m.lead.id}`}</div>
      {showOm && <div className="truncate text-muted">{m.office_manager?.full_name}</div>}
    </button>
  )
}

/** Uchrashuv tafsiloti — yon panelda (kalendar ko'rinib turadi). */
export function MeetingDetail({ m, onClose }: { m: Meeting; onClose: () => void }) {
  const st = MEETING_STATUS[m.status ?? 'scheduled'] ?? MEETING_STATUS.scheduled
  const name = m.lead.contact_name || `Lid #${m.lead.id}`
  const rows: [string, React.ReactNode][] = [
    ['Ofis menejeri', m.office_manager?.full_name ?? '—'],
    ['Operator', m.lead.operator?.full_name ?? '—'],
    ...(m.summary ? [['Izoh', m.summary] as [string, React.ReactNode]] : []),
    ...(m.reschedule_count ? [["Ko'chirilgan", `${m.reschedule_count} marta`] as [string, React.ReactNode]] : []),
    ...(m.cancel_reason ? [['Bekor sababi', m.cancel_reason] as [string, React.ReactNode]] : []),
  ]
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle className="truncate">{name}</SheetTitle>
          <SheetDescription className="flex items-center gap-2">
            <span className={cn('size-2 rounded-full', st.dot)} aria-hidden />
            {st.label}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2.5">
              <Clock size={16} className="shrink-0 text-muted" aria-hidden />
              <span className="font-medium tabular-nums">{dateTime(m.starts_at)} – {hhmm(m.ends_at)}</span>
            </div>
            {m.lead.phone && (
              <div className="flex items-center gap-2.5">
                <Phone size={16} className="shrink-0 text-muted" aria-hidden />
                <a href={`tel:${m.lead.phone}`} className="text-primary-text tabular-nums hover:underline">{phone(m.lead.phone)}</a>
              </div>
            )}
            <div className="flex items-center gap-2.5">
              <User size={16} className="shrink-0 text-muted" aria-hidden />
              <Link to={`/leads/${m.lead.id}`} className="text-primary-text hover:underline">Lid kartasini ochish</Link>
            </div>
          </div>
          <dl className="divide-y divide-line-soft rounded-lg border border-line text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 px-3 py-2.5">
                <dt className="text-muted">{k}</dt>
                <dd className="min-w-0 break-words">{v}</dd>
              </div>
            ))}
          </dl>
          {m.status === 'scheduled' && (
            <div>
              <h3 className="mb-2 text-sm font-medium">Amallar</h3>
              <MeetingActions meeting={m} />
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
