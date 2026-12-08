import { Link } from 'react-router'
import type { Meeting } from '../../api/types'
import { MeetingActions } from '../../components/MeetingActions'
import { Modal } from '../../components/ui'
import { dateTime, phone } from '../../lib/format'
import { hhmm } from '../../lib/dates'
import { MEETING_STATUS } from '../../lib/meetings'

export function MeetingChip({ m, onClick, showOm = false }: { m: Meeting; onClick: () => void; showOm?: boolean }) {
  const st = MEETING_STATUS[m.status ?? 'scheduled']
  return (
    <button onClick={onClick} className={`w-full rounded-lg border px-2 py-2 text-left text-xs transition hover:shadow-sm ${st?.cls ?? ''}`}>
      <div className="flex justify-between gap-1 font-semibold">
        <span>{hhmm(m.starts_at)}–{hhmm(m.ends_at)}</span>
        <span className="font-normal opacity-75">{st?.label}</span>
      </div>
      <div className="truncate font-medium">{m.lead.contact_name || `Lid #${m.lead.id}`}</div>
      {showOm && <div className="truncate opacity-75">{m.office_manager?.full_name}</div>}
    </button>
  )
}

export function MeetingDetail({ m, onClose }: { m: Meeting; onClose: () => void }) {
  return (
    <Modal title="Uchrashuv" onClose={onClose}>
      <dl className="grid grid-cols-[120px_1fr] gap-y-2 text-sm">
        <dt className="text-muted">Mijoz</dt>
        <dd>
          <Link to={`/leads/${m.lead.id}`} className="font-medium text-primary-text hover:underline">{m.lead.contact_name || `Lid #${m.lead.id}`}</Link>
        </dd>
        {m.lead.phone && (
          <>
            <dt className="text-muted">Telefon</dt>
            <dd><a href={`tel:${m.lead.phone}`} className="text-primary-text">{phone(m.lead.phone)}</a></dd>
          </>
        )}
        <dt className="text-muted">Vaqt</dt>
        <dd className="font-medium">{dateTime(m.starts_at)} – {hhmm(m.ends_at)}</dd>
        <dt className="text-muted">Ofis menejeri</dt>
        <dd>{m.office_manager?.full_name}</dd>
        <dt className="text-muted">Operator</dt>
        <dd>{m.lead.operator?.full_name ?? '—'}</dd>
        <dt className="text-muted">Holat</dt>
        <dd>{MEETING_STATUS[m.status ?? '']?.label}</dd>
        {m.summary && (
          <>
            <dt className="text-muted">Izoh</dt>
            <dd>{m.summary}</dd>
          </>
        )}
        {!!m.reschedule_count && (
          <>
            <dt className="text-muted">Ko'chirilgan</dt>
            <dd>{m.reschedule_count} marta</dd>
          </>
        )}
        {m.cancel_reason && (
          <>
            <dt className="text-muted">Bekor sababi</dt>
            <dd>{m.cancel_reason}</dd>
          </>
        )}
      </dl>
      {m.status === 'scheduled' && <MeetingActions meeting={m} />}
    </Modal>
  )
}
