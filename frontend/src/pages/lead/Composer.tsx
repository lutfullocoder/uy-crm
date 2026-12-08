import { CheckSquare, MessageSquare, Pin } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAddNote, useAddTask, useTaskTypes } from '../../api/queries'
import type { DuePreset } from '../../api/types'
import { DUE_PRESETS } from '../../lib/stageRules'
import { ErrorBox } from '../../components/ui'

/** Izoh yoki vazifa yozish — kartaning o'rtasida, bir bosishda. */
export function Composer({ leadId, initialTab = 'note' }: { leadId: number; initialTab?: 'note' | 'task' }) {
  const [tab, setTab] = useState<'note' | 'task'>(initialTab)
  const [text, setText] = useState('')
  const [pinned, setPinned] = useState(false)
  const [preset, setPreset] = useState<DuePreset | 'custom'>('tomorrow')
  const [dueAt, setDueAt] = useState('')
  const [taskType, setTaskType] = useState('')
  const addNote = useAddNote(leadId)
  const addTask = useAddTask(leadId)
  const taskTypes = useTaskTypes()

  const pending = addNote.isPending || addTask.isPending
  const error = tab === 'note' ? addNote.error : addTask.error

  function submit(e: FormEvent) {
    e.preventDefault()
    if (tab === 'note') {
      if (!text.trim()) return
      addNote.mutate({ text: text.trim(), is_pinned: pinned }, { onSuccess: () => { setText(''); setPinned(false) } })
    } else {
      addTask.mutate(
        {
          lead: leadId,
          text: text.trim(),
          task_type: taskType ? Number(taskType) : null,
          ...(preset === 'custom' ? { due_at: dueAt ? new Date(dueAt).toISOString() : undefined } : { due_preset: preset }),
        },
        { onSuccess: () => setText('') },
      )
    }
  }

  return (
    <form onSubmit={submit} className="card p-4">
      <div className="mb-2 flex gap-1">
        <button type="button" onClick={() => setTab('note')} className={`btn px-2 py-2 ${tab === 'note' ? 'bg-primary/10 text-primary-text' : 'text-muted'}`}>
          <MessageSquare size={15} /> Izoh
        </button>
        <button type="button" onClick={() => setTab('task')} className={`btn px-2 py-2 ${tab === 'task' ? 'bg-primary/10 text-primary-text' : 'text-muted'}`}>
          <CheckSquare size={15} /> Vazifa
        </button>
      </div>
      <textarea
        className="input min-h-16 resize-y"
        placeholder={tab === 'note' ? 'Izoh yozing…' : 'Vazifa matni (ixtiyoriy)'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(e)
        }}
      />
      {tab === 'task' && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap gap-2">
            {DUE_PRESETS.map((p) => (
              <button
                type="button"
                key={p.value}
                onClick={() => setPreset(p.value)}
                className={`rounded-full px-4 py-1 text-xs font-medium ${preset === p.value ? 'bg-primary text-white' : 'bg-panel-2 text-muted'}`}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPreset('custom')}
              className={`rounded-full px-4 py-1 text-xs font-medium ${preset === 'custom' ? 'bg-primary text-white' : 'bg-panel-2 text-muted'}`}
            >
              Sana tanlash
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {preset === 'custom' && (
              <input type="datetime-local" className="input w-auto" value={dueAt} onChange={(e) => setDueAt(e.target.value)} required aria-label="Muddat" />
            )}
            <select className="input w-auto" value={taskType} onChange={(e) => setTaskType(e.target.value)} aria-label="Vazifa turi">
              <option value="">Turi…</option>
              {taskTypes.data?.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
        </div>
      )}
      {error && <div className="mt-2"><ErrorBox error={error} /></div>}
      <div className="mt-2 flex items-center justify-between">
        {tab === 'note' ? (
          <label className="flex items-center gap-2 text-xs text-muted">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
            <Pin size={12} /> Tepaga mahkamlash
          </label>
        ) : (
          <span />
        )}
        <button className="btn-primary" disabled={pending}>
          {pending ? 'Saqlanmoqda…' : tab === 'note' ? 'Yozish' : "Vazifa qo'yish"}
        </button>
      </div>
    </form>
  )
}
