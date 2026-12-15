import { Check, Clock, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useCompleteTask } from '../api/queries'
import type { Task } from '../api/types'
import { dateTime } from '../lib/format'
import { Avatar, ErrorBox } from './ui'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/** Ochiq vazifa: muddat, matn va "Bajarildi" (natija bilan).
 *  openSignal: har o'zgarganda (0 dan katta) vazifa ko'rinishga suriladi va natija maydoni ochiladi. */
/** showOwner — mas'ul xodimni ko'rsatish (ROP barcha xodimlarni ko'rganda). */
export function TaskItem({ task, showLead = false, showOwner = false, openSignal = 0 }: { task: Task; showLead?: boolean; showOwner?: boolean; openSignal?: number }) {
  const complete = useCompleteTask()
  const [result, setResult] = useState<string | null>(null)
  const [lastSignal, setLastSignal] = useState(openSignal)
  const root = useRef<HTMLDivElement>(null)
  if (openSignal !== lastSignal) {
    setLastSignal(openSignal)
    if (openSignal > 0 && !task.completed_at) setResult((r) => r ?? '')
  }
  useEffect(() => {
    if (openSignal > 0) root.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [openSignal])
  const done = !!task.completed_at

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!result?.trim()) return
    complete.mutate({ id: task.id, result: result.trim() }, { onSuccess: () => setResult(null) })
  }

  return (
    <div ref={root} className="rounded-lg border border-line bg-panel p-3 text-sm shadow-xs transition-colors hover:border-input">
      <div className="flex items-start gap-2">
        {/* Doira: bosilsa natija maydoni ochiladi (natija majburiy — TZ). Teginish maydoni 44px. */}
        <button
          type="button"
          className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:cursor-default"
          onClick={() => !done && setResult(result === null ? '' : null)}
          disabled={done}
          aria-label={done ? 'Bajarilgan' : 'Bajarildi deb belgilash'}
          aria-pressed={done || result !== null}
        >
          <span
            className={`flex size-5 items-center justify-center rounded-full border-[1.5px] transition-colors ${
              done ? 'border-success bg-success text-white' : result !== null ? 'border-primary bg-accent-subtle text-primary-text' : task.is_overdue ? 'border-danger hover:bg-danger/10' : 'border-faint hover:border-primary-text hover:bg-accent-subtle'
            }`}
          >
            {(done || result !== null) && <Check size={12} strokeWidth={2.5} />}
          </span>
        </button>
        <div className="min-w-0 flex-1">
          {/* Sarlavha: ro'yxatda — mijoz (asosiy), lid kartasida — vazifa turi. O'ngda muddat. */}
          <div className="flex items-start justify-between gap-3">
            {showLead ? (
              <Link
                to={`/leads/${task.lead.id}`}
                className={cn('min-w-0 truncate font-medium text-text hover:text-primary-text hover:underline', done && 'text-muted line-through')}
              >
                {task.lead.contact_name || `Lid #${task.lead.id}`}
              </Link>
            ) : (
              <span className={cn('min-w-0 truncate font-medium', done && 'text-muted line-through')}>{task.task_type?.name ?? 'Vazifa'}</span>
            )}
            <span
              className={cn(
                'inline-flex shrink-0 items-center gap-1 pt-px text-xs tabular-nums',
                task.is_overdue && !done ? 'font-medium text-danger-text' : 'text-muted',
              )}
            >
              <Clock size={12} aria-hidden /> {dateTime(task.due_at)}
            </span>
          </div>
          {showLead && <div className="mt-0.5 text-xs text-muted">{task.task_type?.name ?? 'Vazifa'}</div>}
          {task.text && <p className={cn('mt-1.5 line-clamp-3 text-muted', showLead && 'text-text/90')}>{task.text}</p>}
          {done && task.result && (
            <p className="mt-1.5 rounded-md bg-success/10 px-2 py-1 text-xs text-success-text">Natija: {task.result}</p>
          )}
          {showOwner && task.responsible && (
            <div className="mt-2 flex items-center gap-1.5 text-xs text-muted">
              <Avatar name={task.responsible.full_name} seed={task.responsible.id} size={18} />
              <span className="truncate">{task.responsible.full_name}</span>
            </div>
          )}
        </div>
      </div>
      {result !== null && (
        <form onSubmit={submit} className="mt-3 flex gap-2 border-t border-line-soft pt-3">
          <Input placeholder="Natija — nima bo'ldi? *" required aria-required value={result} onChange={(e) => setResult(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setResult(null)} autoFocus aria-label="Natija" />
          <Button disabled={complete.isPending || !result.trim()}>Bajarildi</Button>
          <Button type="button" variant="ghost" className="w-10 px-0" onClick={() => setResult(null)} aria-label="Bekor">
            <X size={16} />
          </Button>
        </form>
      )}
      {complete.isError && <div className="mt-2"><ErrorBox error={complete.error} /></div>}
    </div>
  )
}
