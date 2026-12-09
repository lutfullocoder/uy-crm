import type { CustomField, DuePreset, Lead, Stage } from '../api/types'
import { missingFields } from './customFields'

export const DUE_PRESETS: { value: DuePreset; label: string }[] = [
  { value: '15m', label: '15 daqiqa' },
  { value: '1h', label: '1 soat' },
  { value: 'today', label: 'Bugun' },
  { value: 'tomorrow', label: 'Ertaga' },
  { value: 'week', label: '1 hafta' },
]

type LeadLike = Pick<Lead, 'has_future_task' | 'quality' | 'loss_reason'>

/** Etap talablaridan qaysi birlari uchun oynada maydon so'rash kerak.
 * `forced` — backend 400 javobida nomlagan talablar (masalan, vazifa bor, lekin muddati o'tgan). */
export function neededFields(stage: Stage, lead: LeadLike, forced: string[] = []) {
  const req = new Set(stage.requirements ?? [])
  const f = new Set(forced)
  return {
    // Backend kelajakdagi ochiq vazifani talab qiladi — `has_future_task` aynan shu shart.
    task: f.has('task') || (req.has('task') && !lead.has_future_task),
    note: req.has('note') || f.has('note'),
    quality: f.has('quality') || (req.has('quality') && !lead.quality),
    loss_reason: f.has('loss_reason') || ((req.has('loss_reason') || stage.kind === 'lost') && !lead.loss_reason),
    meeting: req.has('meeting') || f.has('meeting'),
    booking: req.has('booking') || f.has('booking'),
    sale: req.has('sale') || f.has('sale'),
  }
}

/** `fields` — faol qo'shimcha maydonlar: etap talab qilgan maydon bo'sh bo'lsa ham oyna ochiladi. */
export function needsDialog(stage: Stage, lead: Lead, fields?: CustomField[]) {
  return Object.values(neededFields(stage, lead)).some(Boolean) || missingFields(stage, lead, fields).length > 0
}
