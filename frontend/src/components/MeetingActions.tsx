import { useState } from 'react'
import { useMeetingAction } from '../api/deals'
import type { Meeting } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { startsWithin } from '../lib/format'
import { MeetingDialog } from './MeetingDialog'
import { ErrorBox } from './ui'
import { Button } from '@/components/ui/button'

/** Uchrashuv amallari: keldi / kelmadi (ofis menejeri, ROP), ko'chirish, bekor qilish. */
export function MeetingActions({ meeting }: { meeting: Meeting }) {
  const { hasRole } = useAuth()
  const act = useMeetingAction()
  const [move, setMove] = useState(false)
  const started = startsWithin(meeting.starts_at, 60 * 60_000)
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {hasRole('office_manager', 'rop') && started && (
        <>
          <Button className="bg-success px-2 py-1 text-xs hover:bg-success" disabled={act.isPending} onClick={() => act.mutate({ id: meeting.id, action: 'arrived' })}>
            Keldi
          </Button>
          <Button variant="outline" className="px-2 py-1 text-xs" disabled={act.isPending} onClick={() => act.mutate({ id: meeting.id, action: 'no-show' })}>
            Kelmadi
          </Button>
        </>
      )}
      <Button variant="outline" className="px-2 py-1 text-xs" onClick={() => setMove(true)}>Ko'chirish</Button>
      <Button
 variant="outline" className="px-2 py-1 text-xs text-danger-text"
        disabled={act.isPending}
        onClick={() => {
          const reason = prompt('Bekor qilish sababi')
          if (reason) act.mutate({ id: meeting.id, action: 'cancel', body: { reason } })
        }}
      >
        Bekor
      </Button>
      {act.isError && <div className="w-full"><ErrorBox error={act.error} /></div>}
      {move && <MeetingDialog meeting={meeting} onClose={() => setMove(false)} />}
    </div>
  )
}
