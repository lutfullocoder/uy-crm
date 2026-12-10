import { CheckSquare, MessageSquare, Mic, Paperclip, Pin, Square, X } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { useAddNote, useAddTask, useTaskTypes } from '../../api/queries'
import type { DuePreset } from '../../api/types'
import { DUE_PRESETS } from '../../lib/stageRules'
import { ErrorBox } from '../../components/ui'
import { useVoiceRecorder } from '../../lib/useVoiceRecorder'

const MAX_MB = 20

/** Izoh yoki vazifa yozish — kartaning o'rtasida, bir bosishda. */
export function Composer({ leadId, initialTab = 'note' }: { leadId: number; initialTab?: 'note' | 'task' }) {
  const [tab, setTab] = useState<'note' | 'task'>(initialTab)
  const [text, setText] = useState('')
  const [pinned, setPinned] = useState(false)
  const [preset, setPreset] = useState<DuePreset | 'custom'>('tomorrow')
  const [dueAt, setDueAt] = useState('')
  const [taskType, setTaskType] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const voice = useVoiceRecorder((f) => pick(f))

  function pick(f: File | null | undefined) {
    if (!f) return
    if (f.size > MAX_MB * 1024 * 1024) {
      setFileError(`Fayl ${MAX_MB} MB dan katta bo'lmasin`)
      return
    }
    setFileError(null)
    setFile(f)
  }
  const addNote = useAddNote(leadId)
  const addTask = useAddTask(leadId)
  const taskTypes = useTaskTypes()

  const pending = addNote.isPending || addTask.isPending
  const error = tab === 'note' ? addNote.error : addTask.error

  function submit(e: FormEvent) {
    e.preventDefault()
    if (tab === 'note') {
      if (!text.trim() && !file) return
      addNote.mutate(
        { text: text.trim(), is_pinned: pinned, file },
        { onSuccess: () => { setText(''); setPinned(false); setFile(null); if (fileRef.current) fileRef.current.value = '' } },
      )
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
        onPaste={(e) => {
          // Rasmni buferdan qo'yish (Ctrl+V): skrinshot yoki nusxalangan rasm izohga biriktiriladi.
          const f = Array.from(e.clipboardData.files)[0]
          if (f && tab === 'note') { e.preventDefault(); pick(f) }
        }}
        onDragOver={(e) => { if (tab === 'note' && e.dataTransfer.types.includes('Files')) e.preventDefault() }}
        onDrop={(e) => { const f = e.dataTransfer.files[0]; if (f && tab === 'note') { e.preventDefault(); pick(f) } }}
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
      {tab === 'note' && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" className="hidden" onChange={(e) => pick(e.target.files?.[0])} aria-label="Fayl tanlash" />
          <button type="button" className="btn-ghost h-10 px-2 text-xs" onClick={() => fileRef.current?.click()} disabled={voice.recording}>
            <Paperclip size={15} /> Fayl yoki rasm
          </button>
          {voice.supported &&
            (voice.recording ? (
              <button type="button" className="btn-outline h-10 border-danger px-2 text-xs text-danger-text" onClick={voice.stop}>
                <Square size={13} className="fill-current" /> To'xtatish · {Math.floor(voice.seconds / 60)}:{String(voice.seconds % 60).padStart(2, '0')}
              </button>
            ) : (
              <button type="button" className="btn-ghost h-10 px-2 text-xs" onClick={voice.start}>
                <Mic size={15} /> Ovozli xabar
              </button>
            ))}
          {file && (
            <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-panel-2 py-1 pl-4 pr-1 text-xs">
              <span className="truncate">{file.name}</span>
              <span className="text-muted">· {Math.max(1, Math.round(file.size / 1024))} KB</span>
              <button type="button" className="btn-ghost h-8 w-8 p-0" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = '' }} aria-label="Faylni olib tashlash">
                <X size={14} />
              </button>
            </span>
          )}
          {(fileError || voice.error) && <span className="text-xs text-danger-text">{fileError || voice.error}</span>}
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
        <button className="btn-primary" disabled={pending || voice.recording}>
          {pending ? 'Saqlanmoqda…' : tab === 'note' ? 'Yozish' : "Vazifa qo'yish"}
        </button>
      </div>
    </form>
  )
}
