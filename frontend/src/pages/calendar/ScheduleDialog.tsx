import { Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useCrud, useDaysOff, useWorkSchedules } from '../../api/deals'
import { useOfficeManagers } from '../../api/queries'
import type { DayOff, WorkSchedule } from '../../api/types'
import { ErrorBox, Modal } from '../../components/ui'
import { dateOnly } from '../../lib/format'
import { WEEKDAYS } from '../../lib/dates'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'

function DayRow({ om, weekday, row }: { om: number; weekday: number; row?: WorkSchedule }) {
  const crud = useCrud<WorkSchedule>('/work-schedules', 'work-schedules')
  const [start, setStart] = useState(row?.start_time?.slice(0, 5) ?? '09:00')
  const [end, setEnd] = useState(row?.end_time?.slice(0, 5) ?? '18:00')
  const [slot, setSlot] = useState(String(row?.slot_minutes ?? 60))
  const err = crud.create.error ?? crud.update.error ?? crud.remove.error
  const dirty = row && (start !== row.start_time.slice(0, 5) || end !== row.end_time.slice(0, 5) || slot !== String(row.slot_minutes))

  function save() {
    const body = { office_manager: om, weekday, start_time: start, end_time: end, slot_minutes: Number(slot) }
    if (row) crud.update.mutate({ id: row.id, body })
    else crud.create.mutate(body)
  }

  return (
    <div className="py-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className={`w-24 ${row ? 'font-medium' : 'text-muted'}`}>{WEEKDAYS[weekday]}</span>
        <Input type="time" className="w-24 py-1" value={start} onChange={(e) => setStart(e.target.value)} aria-label="Boshlanishi" />
        <span>–</span>
        <Input type="time" className="w-24 py-1" value={end} onChange={(e) => setEnd(e.target.value)} aria-label="Tugashi" />
        <NativeSelect className="w-20 py-1" value={slot} onChange={(e) => setSlot(e.target.value)} aria-label="Uchrashuv davomiyligi">
          {[30, 45, 60, 90, 120].map((m) => (
            <option key={m} value={m}>{m} daq</option>
          ))}
        </NativeSelect>
        {row ? (
          <>
            {dirty && <Button className="px-2 py-1 text-xs" onClick={save}>Saqlash</Button>}
            <Button variant="ghost" className="p-2 text-danger-text" onClick={() => crud.remove.mutate(row.id)} title="Dam olish kuni qilish" aria-label="O'chirish">
              <Trash2 size={14} />
            </Button>
          </>
        ) : (
          <Button variant="outline" className="px-2 py-1 text-xs" onClick={save}>Ish kuni qilish</Button>
        )}
      </div>
      {err && <ErrorBox error={err} />}
    </div>
  )
}

/** Ofis menejeri ish jadvali va dam olish kunlari (ROP tahrirlaydi). */
export function ScheduleDialog({ onClose, initialOm }: { onClose: () => void; initialOm?: number }) {
  const managers = useOfficeManagers()
  const [om, setOm] = useState<number | undefined>(initialOm)
  const omId = om ?? managers.data?.[0]?.id
  const schedules = useWorkSchedules(omId)
  const daysOff = useDaysOff(omId)
  const offCrud = useCrud<DayOff>('/days-off', 'days-off')
  const [offDate, setOffDate] = useState('')
  const [offReason, setOffReason] = useState('')

  function addOff(e: FormEvent) {
    e.preventDefault()
    if (!omId || !offDate) return
    offCrud.create.mutate({ office_manager: omId, date: offDate, reason: offReason }, { onSuccess: () => { setOffDate(''); setOffReason('') } })
  }

  return (
    <Modal title="Ish jadvali" onClose={onClose} wide>
      <NativeSelect className="mb-4 w-auto" value={omId ?? ''} onChange={(e) => setOm(Number(e.target.value))} aria-label="Ofis menejeri">
        {managers.data?.map((u) => (
          <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
        ))}
      </NativeSelect>
      {omId && schedules.data && (
        <div key={omId} className="divide-y divide-line">
          {WEEKDAYS.map((_, wd) => (
            <DayRow key={`${omId}-${wd}-${schedules.data.find((s) => s.weekday === wd)?.id ?? 'n'}`} om={omId} weekday={wd} row={schedules.data.find((s) => s.weekday === wd)} />
          ))}
        </div>
      )}
      <h3 className="mb-2 mt-6 text-sm font-semibold">Dam olish kunlari</h3>
      <form onSubmit={addOff} className="mb-2 flex flex-wrap gap-2">
        <Input type="date" className="w-auto" value={offDate} onChange={(e) => setOffDate(e.target.value)} required aria-label="Sana" />
        <Input className="w-auto flex-1" placeholder="Sabab" value={offReason} onChange={(e) => setOffReason(e.target.value)} />
        <Button  disabled={offCrud.create.isPending}>Qo'shish</Button>
      </form>
      {offCrud.create.isError && <ErrorBox error={offCrud.create.error} />}
      <div className="divide-y divide-line text-sm">
        {daysOff.data?.map((d) => (
          <div key={d.id} className="flex items-center justify-between py-2">
            <span>
              {dateOnly(d.date)} {d.reason && <span className="text-muted">· {d.reason}</span>}
            </span>
            <Button variant="ghost" className="p-2 text-danger-text" onClick={() => offCrud.remove.mutate(d.id)} aria-label="O'chirish">
              <Trash2 size={14} />
            </Button>
          </div>
        ))}
        {daysOff.data && !daysOff.data.length && <div className="py-2 text-xs text-muted">Yo'q</div>}
      </div>
    </Modal>
  )
}
