import { CalendarPlus } from 'lucide-react'
import { useState } from 'react'
import { useMeetings } from '../../api/deals'
import { MeetingDialog } from '../../components/MeetingDialog'
import { MeetingActions } from '../../components/MeetingActions'
import { dateTime } from '../../lib/format'
import { MEETING_STATUS } from '../../lib/meetings'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

export function MeetingsCard({ leadId }: { leadId: number }) {
  const q = useMeetings({ lead: leadId })
  const [open, setOpen] = useState(false)
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">Uchrashuvlar</h3>
        <Button variant="outline" className="px-2 py-1 text-xs" onClick={() => setOpen(true)}>
          <CalendarPlus size={13} /> Belgilash
        </Button>
      </div>
      <div className="space-y-2">
        {q.data?.map((m) => (
          <div key={m.id} className={`rounded-lg border p-2 text-sm ${MEETING_STATUS[m.status ?? '']?.cls ?? ''}`}>
            <div className="flex justify-between gap-2">
              <span className="font-medium">{dateTime(m.starts_at)}</span>
              <span className="text-xs">{MEETING_STATUS[m.status ?? '']?.label}</span>
            </div>
            <div className="text-xs opacity-80">{m.office_manager?.full_name}{m.summary ? ` · ${m.summary}` : ''}</div>
            {m.status === 'scheduled' && <MeetingActions meeting={m} />}
          </div>
        ))}
        {q.data && !q.data.length && <div className="text-xs text-muted">Uchrashuv belgilanmagan</div>}
      </div>
      {open && <MeetingDialog leadId={leadId} onClose={() => setOpen(false)} />}
    </Card>
  )
}
