import { AlertTriangle, CheckSquare, Clock } from 'lucide-react'
import { useLeadTasks } from '../../api/queries'
import type { Task } from '../../api/types'
import { dateTime } from '../../lib/format'
import { cn } from '@/lib/utils'

/** Sarlavhadagi «Keyingi» belgi: eng yaqin ochiq vazifa. Bosilsa — lentadagi vazifa natija maydoni bilan ochiladi.
 *  Vazifa yo'q bo'lsa — sariq ogohlantirish, bosilsa vazifa qo'yish paneli ochiladi. */
export function NextTaskChip({ leadId, onOpen, onAdd }: {
  leadId: number
  onOpen: (task: Task) => void
  onAdd: () => void
}) {
  const tasks = useLeadTasks(leadId)
  if (!tasks.data) return null
  const next = [...tasks.data.results]
    .filter((t) => !t.completed_at)
    .sort((a, b) => a.due_at.localeCompare(b.due_at))[0]

  const base = 'flex min-h-9 w-full items-center gap-2 rounded-md border px-3 py-1.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/35'
  if (!next)
    return (
      <button type="button" onClick={onAdd} className={cn(base, 'border-warning/40 bg-warning/10 text-warning-text hover:bg-warning/15')}>
        <AlertTriangle size={16} className="shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate">Keyingi qadam yo'q</span>
        <span className="shrink-0 font-medium">Vazifa qo'yish</span>
      </button>
    )

  const overdue = next.is_overdue
  return (
    <button
      type="button"
      onClick={() => onOpen(next)}
      className={cn(base, overdue ? 'border-danger/40 bg-danger/10 hover:bg-danger/15' : 'border-line bg-panel-2/50 hover:bg-panel-2')}
      aria-label={`Keyingi vazifa: ${next.task_type?.name ?? 'Vazifa'}, ${overdue ? "muddati o'tgan, " : ''}${dateTime(next.due_at)}. Bajarish`}
    >
      <CheckSquare size={16} className="shrink-0 text-muted" aria-hidden />
      <span className="min-w-0 flex-1 truncate">
        <span className="text-muted">Keyingi: </span>
        <span className="font-medium">{next.task_type?.name ?? 'Vazifa'}</span>
        {next.text && <span className="text-muted"> · {next.text}</span>}
      </span>
      <span className={cn('inline-flex shrink-0 items-center gap-1 tabular-nums', overdue ? 'text-danger-text' : 'text-muted')}>
        <Clock size={14} aria-hidden /> {dateTime(next.due_at)}
      </span>
    </button>
  )
}
