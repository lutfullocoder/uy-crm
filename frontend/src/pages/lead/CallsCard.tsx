import { PhoneIncoming, PhoneMissed, PhoneOutgoing } from 'lucide-react'
import { useCalls } from '../../api/deals'
import type { Call } from '../../api/types'
import { CallRecording } from '../../components/CallRecording'
import { Empty } from '../../components/ui'
import { callLabel, duration } from '../../lib/calls'
import { dateTime } from '../../lib/format'
import { Card } from '@/components/ui/card'

function CallRow({ c }: { c: Call }) {
  const missed = c.status === 'missed'
  const Icon = missed ? PhoneMissed : c.direction === 'inbound' ? PhoneIncoming : PhoneOutgoing
  return (
    <div className="py-2 text-sm">
      <div className="flex items-center gap-2">
        <Icon size={16} className={missed ? 'text-danger-text' : 'text-success-text'} />
        <div className="min-w-0 flex-1">
          <div className="font-medium">
            {callLabel(c)}
            {!missed && c.talk_seconds ? ` · ${duration(c.talk_seconds)}` : ''}
          </div>
          <div className="text-xs text-muted">
            {c.user_name || c.extension || '—'} · {dateTime(c.started_at)}
          </div>
        </div>
        {c.has_recording && <CallRecording callId={c.id} />}
      </div>
    </div>
  )
}

export function CallsCard({ leadId }: { leadId: number }) {
  const q = useCalls(leadId)
  const calls = q.data?.results ?? []
  return (
    <Card className="p-4">
      <h3 className="mb-1 text-sm font-semibold">
        Qo'ng'iroqlar {q.data && <span className="font-normal text-muted">({q.data.count})</span>}
      </h3>
      <div className="divide-y divide-line">
        {calls.slice(0, 10).map((c) => (
          <CallRow key={c.id} c={c} />
        ))}
      </div>
      {q.data && !calls.length && <Empty hint="Sarlavhadagi «Qo'ng'iroq» tugmasi bilan qo'ng'iroq qiling.">Qo'ng'iroq yo'q</Empty>}
    </Card>
  )
}
