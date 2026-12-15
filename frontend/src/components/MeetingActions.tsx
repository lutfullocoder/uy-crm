import { useState, type FormEvent } from 'react'
import { useMeetingAction } from '../api/deals'
import type { Meeting } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { startsWithin } from '../lib/format'
import { MeetingDialog } from './MeetingDialog'
import { ErrorBox } from './ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/** Uchrashuv amallari: keldi / kelmadi (ofis menejeri, ROP), ko'chirish, bekor qilish (sabab majburiy). */
export function MeetingActions({ meeting }: { meeting: Meeting }) {
  const { hasRole } = useAuth()
  const act = useMeetingAction()
  const [move, setMove] = useState(false)
  const [reason, setReason] = useState<string | null>(null)
  const started = startsWithin(meeting.starts_at, 60 * 60_000)

  function cancel(e: FormEvent) {
    e.preventDefault()
    if (!reason?.trim()) return
    act.mutate({ id: meeting.id, action: 'cancel', body: { reason: reason.trim() } }, { onSuccess: () => setReason(null) })
  }

  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap gap-2">
        {hasRole('office_manager', 'rop') && started && (
          <>
            <Button size="sm" className="bg-success hover:bg-success/90" disabled={act.isPending} onClick={() => act.mutate({ id: meeting.id, action: 'arrived' })}>
              Keldi
            </Button>
            <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate({ id: meeting.id, action: 'no-show' })}>
              Kelmadi
            </Button>
          </>
        )}
        <Button size="sm" variant="outline" onClick={() => setMove(true)}>Ko'chirish</Button>
        <Button
          size="sm"
          variant="outline"
          className="text-danger-text hover:bg-danger/10 hover:text-danger-text"
          disabled={act.isPending}
          aria-expanded={reason !== null}
          onClick={() => setReason((r) => (r === null ? '' : null))}
        >
          Bekor qilish
        </Button>
      </div>
      {reason !== null && (
        <form onSubmit={cancel} className="flex gap-2">
          <Input
            autoFocus
            required
            aria-required
            aria-label="Bekor qilish sababi"
            placeholder="Bekor qilish sababi *"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button type="submit" size="sm" variant="destructive" className="h-9" disabled={act.isPending || !reason.trim()}>
            Tasdiqlash
          </Button>
        </form>
      )}
      {act.isError && <ErrorBox error={act.error} />}
      {move && <MeetingDialog meeting={meeting} onClose={() => setMove(false)} />}
    </div>
  )
}
