import { Clock, Megaphone } from 'lucide-react'
import type { Lead } from '../../api/types'
import { Avatar } from '../../components/ui'
import { todayYmd } from '../../lib/dates'
import { dateTime, isPast, money, phone } from '../../lib/format'
import { Card } from '@/components/ui/card'

/** Vazifa holati (TZ): qizil — muddati o'tgan, yashil — bugun, kulrang — keyingi, sariq — vazifa yo'q. */
function taskTone(lead: Lead): { bar: string; label: string } {
  if (!lead.has_open_task || !lead.next_task_due) return { bar: 'before:bg-warning', label: "Vazifa yo'q" }
  if (isPast(lead.next_task_due)) return { bar: 'before:bg-danger', label: "Vazifa muddati o'tgan" }
  if (lead.next_task_due.slice(0, 10) === todayYmd()) return { bar: 'before:bg-success', label: 'Vazifa bugun' }
  return { bar: 'before:bg-neutral', label: 'Vazifa keyinroq' }
}

/** Kanbandagi lid kartochkasi. */
export function LeadMiniCard({ lead, dragging = false }: { lead: Lead; dragging?: boolean }) {
  const name = lead.name || 'Nomsiz mijoz'
  const tone = taskTone(lead)
  const overdue = isPast(lead.next_task_due)
  const extraTags = lead.tags.length - 3
  return (
    <Card
      className={`relative overflow-hidden p-4 pl-4 text-sm transition select-none before:absolute before:inset-y-0 before:left-0 before:w-[3px] ${tone.bar} ${
        dragging ? 'rotate-1 shadow-lg ring-2 ring-primary' : 'hover:border-primary/50'
      }`}
      aria-label={`${name}. ${tone.label}`}
    >
      <div className="flex items-start gap-2">
        <Avatar name={name} seed={lead.contact.id} size={32} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{name}</div>
          <div className="truncate text-xs text-muted tabular-nums">{phone(lead.contact.phones[0])}</div>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
        <span className="truncate">{lead.responsible?.full_name ?? 'Biriktirilmagan'}</span>
        {lead.amount && <span className="shrink-0 font-medium text-text tabular-nums">{money(lead.amount, lead.currency)}</span>}
      </div>
      {(lead.source || lead.tags.length > 0) && (
        <div className="mt-2 flex flex-wrap gap-1">
          {lead.source && (
            <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-border px-2 py-1 text-xs text-muted" title="Manba">
              <Megaphone size={11} aria-hidden />
              <span className="sr-only">Manba: </span>
              <span className="truncate">{lead.source.name}</span>
            </span>
          )}
          {lead.tags.slice(0, 3).map((t) => (
            <span key={t.id} className="inline-flex items-center gap-1 rounded-full bg-panel-2 px-2 py-1 text-xs">
              <span className="h-2 w-2 rounded-full" style={{ background: t.color || 'var(--color-neutral)' }} aria-hidden />
              {t.name}
            </span>
          ))}
          {extraTags > 0 && <span className="rounded-full bg-panel-2 px-2 py-1 text-xs text-muted">+{extraTags}</span>}
        </div>
      )}
      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
        {lead.next_task_due ? (
          <span className={`inline-flex items-center gap-1 ${overdue ? 'text-danger-text' : 'text-muted'}`}>
            <Clock size={12} />
            {dateTime(lead.next_task_due)}
          </span>
        ) : (
          <span className="text-warning-text">Vazifa yo'q</span>
        )}
        {lead.days_in_stage > 0 && <span className="text-muted">{lead.days_in_stage} kun etapda</span>}
      </div>
    </Card>
  )
}
