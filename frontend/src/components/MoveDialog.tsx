import { useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { useCustomFields } from '../api/config'
import { useLossReasons, useMoveLead, useTaskTypes } from '../api/queries'
import type { ChessUnit, DuePreset, Lead, LeadMoveRequest, Stage } from '../api/types'
import { ApartmentPicker } from './ApartmentPicker'
import { SlotPicker, type SlotValue } from './SlotPicker'
import { DUE_PRESETS, neededFields } from '../lib/stageRules'
import { missingFields, toApiValue, type FieldValue, canEditField } from '../lib/customFields'
import { CustomFieldInput } from './CustomFieldInput'
import { ErrorBox, Modal, StageBadge } from './ui'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/native-select'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'

interface Props {
  lead: Lead
  stage: Stage
  /** Oldingi urinishdagi backend xatosi (kanbanda sudraganda). */
  initialError?: unknown
  onClose: () => void
  onDone?: () => void
}

/** 400 javobidagi talab kalitlari: {"detail": "...", "task": "...", "note": "..."} */
function errorKeys(err: unknown): string[] {
  if (!(err instanceof ApiError) || err.status !== 400 || !err.data || typeof err.data !== 'object') return []
  return Object.keys(err.data as object)
}

/** 400 javobidagi to'ldirilmagan qo'shimcha maydonlar: {"custom_data": {"kod": "Nomi majburiy."}} */
function customErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !err.data || typeof err.data !== 'object') return {}
  const cd = (err.data as { custom_data?: unknown }).custom_data
  return cd && typeof cd === 'object' ? (cd as Record<string, string>) : {}
}

/** Etapga o'tish oynasi: etap talab qilgan ma'lumotlarni shu yerda to'ldiradi va bitta so'rovda yuboradi. */
export function MoveDialog({ lead, stage, initialError, onClose, onDone }: Props) {
  const move = useMoveLead()
  const shownError = move.error ?? initialError
  const need = neededFields(stage, lead, [...errorKeys(initialError), ...errorKeys(move.error)])
  const taskTypes = useTaskTypes()
  const lossReasons = useLossReasons()
  const fields = useCustomFields()
  const cfErrors = { ...customErrors(initialError), ...customErrors(move.error) }
  // Etap talab qilgan bo'sh maydonlar + backend nomlagan maydonlar (rolga ko'rinadiganlari).
  const needCustom = (fields.data ?? []).filter(
    (f) => canEditField(f) && (missingFields(stage, lead, [f]).length > 0 || f.code in cfErrors),
  )
  const [custom, setCustom] = useState<Record<string, FieldValue>>({})

  const [note, setNote] = useState('')
  const [taskText, setTaskText] = useState('')
  const [taskType, setTaskType] = useState<string>('')
  const [duePreset, setDuePreset] = useState<DuePreset>('tomorrow')
  const [quality, setQuality] = useState<'qualified' | 'unqualified' | ''>('')
  const [lossReason, setLossReason] = useState('')
  const [lossComment, setLossComment] = useState('')
  const [slot, setSlot] = useState<SlotValue | null>(null)
  const [meetingSummary, setMeetingSummary] = useState('')
  const [unit, setUnit] = useState<ChessUnit | null>(null)
  const [amount, setAmount] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    const body: LeadMoveRequest = { stage: stage.id }
    if (note.trim()) body.note = note.trim()
    const cd: Record<string, FieldValue> = {}
    for (const f of needCustom) {
      const v = toApiValue(f, custom[f.code])
      if (v != null) cd[f.code] = v
    }
    if (Object.keys(cd).length) body.custom_data = cd
    if (need.task) body.task = { text: taskText, due_preset: duePreset, task_type: taskType ? Number(taskType) : null }
    if (need.quality && quality) body.quality = quality
    if (need.loss_reason && lossReason) {
      body.loss_reason = Number(lossReason)
      if (lossComment) body.loss_comment = lossComment
    }
    if (need.meeting && slot) body.meeting = { office_manager: slot.office_manager, starts_at: slot.starts_at, summary: meetingSummary }
    if (need.booking && unit) body.booking = { apartment: unit.id, amount }
    if (need.sale && unit) body.sale = { apartment: unit.id, price: amount }
    move.mutate({ id: lead.id, body }, { onSuccess: () => (onDone ?? onClose)() })
  }

  const err = shownError instanceof ApiError ? shownError : null

  return (
    <Modal title="Etapga o'tkazish" onClose={onClose} wide={need.booking || need.sale}>
      <form onSubmit={submit} className="space-y-4">
        <div className="text-sm text-muted">
          <span className="font-medium text-text">{lead.contact.full_name || 'Nomsiz'}</span> →{' '}
          <StageBadge name={stage.name} color={stage.color} />
        </div>
        {stage.instruction && (
          <div className="rounded-lg bg-warning/15 px-4 py-2 text-xs text-warning-text">{stage.instruction}</div>
        )}

        {needCustom.length > 0 && (
          <fieldset className="space-y-2">
            <Label asChild><legend className="mb-1.5">Etap uchun majburiy ma'lumot</legend></Label>
            {needCustom.map((f) => (
              <div key={f.code}>
                <Label className="mb-1.5 text-muted" htmlFor={`mv-cf-${f.code}`}>{f.name} *</Label>
                <CustomFieldInput
                  id={`mv-cf-${f.code}`}
                  field={f}
                  value={custom[f.code]}
                  invalid={!!cfErrors[f.code] && custom[f.code] == null}
                  onChange={(v) => setCustom({ ...custom, [f.code]: v })}
                />
              </div>
            ))}
          </fieldset>
        )}

        {need.quality && (
          <div>
            <Label asChild><span className="mb-1.5">Sifat *</span></Label>
            <div className="flex gap-2">
              {(
                [
                  ['qualified', 'Sifatli'],
                  ['unqualified', 'Sifatsiz'],
                ] as const
              ).map(([v, l]) => (
                <Button
                  type="button"
                  key={v}
                  onClick={() => setQuality(v)}
                  variant={quality === v ? 'default' : 'outline'} className="flex-1"
                >
                  {l}
                </Button>
              ))}
            </div>
          </div>
        )}

        {need.loss_reason && (
          <div className="space-y-2">
            <Label className="mb-1.5" htmlFor="mv-loss">Yo'qotish sababi *</Label>
            <NativeSelect id="mv-loss"  value={lossReason} onChange={(e) => setLossReason(e.target.value)}>
              <option value="">Tanlang…</option>
              {lossReasons.data?.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </NativeSelect>
            <Input  placeholder="Izoh (ixtiyoriy)" value={lossComment} onChange={(e) => setLossComment(e.target.value)} />
          </div>
        )}

        {need.task && (
          <div className="space-y-2">
            <Label asChild><span className="mb-1.5">Keyingi vazifa *</span></Label>
            <div className="flex flex-wrap gap-2">
              {DUE_PRESETS.map((p) => (
                <button
                  type="button"
                  key={p.value}
                  onClick={() => setDuePreset(p.value)}
                  className={`rounded-full px-4 py-1 text-xs font-medium ${
                    duePreset === p.value ? 'bg-primary text-white' : 'bg-panel-2 text-muted'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <NativeSelect  value={taskType} onChange={(e) => setTaskType(e.target.value)} aria-label="Vazifa turi">
              <option value="">Vazifa turi…</option>
              {taskTypes.data?.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </NativeSelect>
            <Input  placeholder="Vazifa matni" value={taskText} onChange={(e) => setTaskText(e.target.value)} />
          </div>
        )}

        {need.meeting && (
          <div className="space-y-2">
            <Label asChild><span className="mb-1.5">Uchrashuv *</span></Label>
            <SlotPicker value={slot} onChange={setSlot} />
            <Input  placeholder="Qisqacha" value={meetingSummary} onChange={(e) => setMeetingSummary(e.target.value)} />
          </div>
        )}

        {(need.booking || need.sale) && (
          <div className="space-y-2">
            <Label asChild><span className="mb-1.5">{need.sale ? 'Sotuv' : 'Bron'} *</span></Label>
            <ApartmentPicker
              value={unit}
              onChange={(u) => {
                setUnit(u)
                if (need.sale) setAmount(String(Number(u.total_price)))
              }}
              allow={need.sale ? ['available', 'booked'] : ['available']}
            />
            <Input  inputMode="decimal" placeholder={need.sale ? 'Sotuv narxi' : 'Bron summasi'} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
        )}

        <div>
          <Label className="mb-1.5" htmlFor="mv-note">Izoh{need.note ? ' *' : ''}</Label>
          <Textarea id="mv-note" className="min-h-20" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>

        {err && <ErrorBox error={err} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Bekor qilish</Button>
          <Button type="submit"  disabled={move.isPending}>
            {move.isPending ? 'Saqlanmoqda…' : "O'tkazish"}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
