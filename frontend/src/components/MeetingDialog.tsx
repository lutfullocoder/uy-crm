import { useState, type FormEvent } from 'react'
import { useCreateMeeting, useMeetingAction } from '../api/deals'
import type { Meeting } from '../api/types'
import { SlotPicker, type SlotValue } from './SlotPicker'
import { ErrorBox, Modal } from './ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/** Uchrashuv belgilash (lid uchun) yoki mavjudini ko'chirish. */
export function MeetingDialog({ leadId, meeting, onClose }: { leadId?: number; meeting?: Meeting; onClose: () => void }) {
  const create = useCreateMeeting()
  const action = useMeetingAction()
  const [slot, setSlot] = useState<SlotValue | null>(null)
  const [summary, setSummary] = useState('')
  const busy = create.isPending || action.isPending
  const error = create.error ?? action.error

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!slot) return
    if (meeting)
      action.mutate(
        { id: meeting.id, action: 'reschedule', body: { starts_at: slot.starts_at, office_manager: slot.office_manager, outside_schedule: !!slot.outside_schedule } },
        { onSuccess: onClose },
      )
    else if (leadId) create.mutate({ lead: leadId, ...slot, summary }, { onSuccess: onClose })
  }

  return (
    <Modal title={meeting ? "Uchrashuvni ko'chirish" : 'Uchrashuv belgilash'} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <SlotPicker value={slot} onChange={setSlot} />
        {!meeting && (
          <Input  placeholder="Qisqacha (nima ko'rsatiladi, kim keladi)" value={summary} onChange={(e) => setSummary(e.target.value)} />
        )}
        {error && <ErrorBox error={error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Bekor qilish</Button>
          <Button  disabled={!slot || busy}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</Button>
        </div>
      </form>
    </Modal>
  )
}
