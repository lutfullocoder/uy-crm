import { Check, Clock, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useCompleteTask } from '../api/queries'
import type { Task } from '../api/types'
import { dateTime } from '../lib/format'
import { ErrorBox } from './ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/** Ochiq vazifa: muddat, matn va "Bajarildi" (natija bilan).
 *  openSignal: har o'zgarganda (0 dan katta) vazifa ko'rinishga suriladi va natija maydoni ochiladi. */
export function TaskItem({ task, showLead = false, openSignal = 0 }: { task: Task; showLead?: boolean; openSignal?: number }) {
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
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={`font-medium ${done ? 'text-muted line-through' : ''}`}>{task.task_type?.name ?? 'Vazifa'}</span>
            <span className={`inline-flex items-center gap-1 text-xs ${task.is_overdue && !done ? 'text-danger-text' : 'text-muted'}`}>
              <Clock size={12} /> {dateTime(task.due_at)}
            </span>
          </div>
          {showLead && (
            <Link to={`/leads/${task.lead.id}`} className="text-xs font-medium text-primary-text hover:underline">
              {task.lead.contact_name || `Lid #${task.lead.id}`}
            </Link>
          )}
          {task.text && <div className="mt-1 text-muted">{task.text}</div>}
          {done && task.result && <div className="mt-1 text-xs text-success-text">Natija: {task.result}</div>}
          {showLead && <div className="text-xs text-muted">{task.responsible?.full_name}</div>}
        </div>
      </div>
      {result !== null && (
        <form onSubmit={submit} className="mt-2 flex gap-2">
          <Input  placeholder="Natija *" required aria-required value={result} onChange={(e) => setResult(e.target.value)} autoFocus aria-label="Natija" />
          <Button  disabled={complete.isPending}>Bajarildi</Button>
          <Button type="button" variant="ghost" className="w-10 px-0" onClick={() => setResult(null)} aria-label="Bekor">
            <X size={16} />
          </Button>
        </form>
      )}
      {complete.isError && <div className="mt-2"><ErrorBox error={complete.error} /></div>}
    </div>
  )
}
