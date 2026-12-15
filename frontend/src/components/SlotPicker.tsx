import { Checkbox } from '@/components/ui/checkbox'
import { useState } from 'react'
import { useSlots } from '../api/deals'
import { useOfficeManagers } from '../api/queries'
import { Spinner } from './ui'
import { SelectField } from '@/components/ui/select-field'
import { Input } from '@/components/ui/input'

export interface SlotValue {
  office_manager: number
  starts_at: string
  outside_schedule?: boolean
}

const WD = ['Yak', 'Du', 'Se', 'Cho', 'Pa', 'Ju', 'Sha']

function hhmm(iso: string) {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Ofis menejerlarining bo'sh soatlari (7 kun). Jadvaldan tashqari vaqtni ham tanlash mumkin. */
export function SlotPicker({ value, onChange }: { value: SlotValue | null; onChange: (v: SlotValue) => void }) {
  const managers = useOfficeManagers()
  const [om, setOm] = useState<string>('')
  const [custom, setCustom] = useState(false)
  const [customAt, setCustomAt] = useState('')
  const slots = useSlots({ days: 7, office_manager: om || undefined }, !custom)

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <SelectField className="w-auto py-2" value={om} onChange={(e) => setOm(e.target.value)} aria-label="Ofis menejeri">
          <option value="">Barcha ofis menejerlari</option>
          {managers.data?.map((u) => (
            <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
          ))}
        </SelectField>
        <label className="flex items-center gap-2 text-xs text-muted">
          <Checkbox checked={custom} onCheckedChange={(v) => setCustom(v === true)} /> Jadvaldan tashqari
        </label>
      </div>
      {custom ? (
        <Input
          type="datetime-local"
          
          value={customAt}
          onChange={(e) => {
            setCustomAt(e.target.value)
            const m = Number(om || managers.data?.[0]?.id)
            if (e.target.value && m) onChange({ office_manager: m, starts_at: new Date(e.target.value).toISOString(), outside_schedule: true })
          }}
          aria-label="Uchrashuv vaqti"
        />
      ) : slots.isPending ? (
        <Spinner />
      ) : (
        <div className="max-h-60 space-y-2 overflow-y-auto">
          {slots.data?.map((day) => {
            const free = day.slots.filter((s) => s.is_free && new Date(s.starts_at) > new Date())
            if (!free.length) return null
            const d = new Date(`${day.date}T00:00:00`)
            return (
              <div key={`${day.office_manager.id}-${day.date}`}>
                <div className="mb-1 text-xs text-muted">
                  {WD[d.getDay()]}, {d.getDate()}.{String(d.getMonth() + 1).padStart(2, '0')} · {day.office_manager.full_name}
                </div>
                <div className="flex flex-wrap gap-1">
                  {free.map((s) => {
                    const active = value?.starts_at === s.starts_at && value.office_manager === day.office_manager.id
                    return (
                      <button
                        type="button"
                        key={s.starts_at}
                        onClick={() => onChange({ office_manager: day.office_manager.id, starts_at: s.starts_at })}
                        className={`rounded-lg px-2 py-1 text-xs font-medium ${active ? 'bg-primary text-white shadow-xs' : 'bg-panel-2 text-text hover:bg-accent-subtle hover:text-primary-text'}`}
                      >
                        {hhmm(s.starts_at)}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
          {slots.data && !slots.data.some((d) => d.slots.some((s) => s.is_free)) && (
            <div className="text-xs text-muted">Bo'sh vaqt yo'q</div>
          )}
        </div>
      )}
    </div>
  )
}
