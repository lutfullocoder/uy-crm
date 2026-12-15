import { Checkbox } from '@/components/ui/checkbox'
import { CheckSquare, MessageSquare, Mic, Paperclip, Pin, Square, X } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { useAddNote, useAddTask, useTaskTypes } from '../../api/queries'
import type { DuePreset } from '../../api/types'
import { DUE_PRESETS } from '../../lib/stageRules'
import { ErrorBox } from '../../components/ui'
import { useVoiceRecorder } from '../../lib/useVoiceRecorder'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { SelectField } from '@/components/ui/select-field'
import { Input } from '@/components/ui/input'

const MAX_MB = 20

/** Izoh yoki vazifa yozish — lenta ostida qotirilgan panel (amoCRM uslubi). */
export function Composer({ leadId, initialTab = 'note', focus = false }: { leadId: number; initialTab?: 'note' | 'task'; focus?: boolean }) {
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
    <form onSubmit={submit} className="shrink-0 border-t border-line bg-panel px-4 py-3 md:px-6">
      <div className="mb-2 flex gap-1 max-md:mb-1">
        <Button type="button" onClick={() => setTab('note')} variant={tab === 'note' ? 'secondary' : 'ghost'} className="px-2 py-2">
          <MessageSquare size={15} /> Izoh
        </Button>
        <Button type="button" onClick={() => setTab('task')} variant={tab === 'task' ? 'secondary' : 'ghost'} className="px-2 py-2">
          <CheckSquare size={15} /> Vazifa
        </Button>
      </div>
      <Textarea
        onPaste={(e) => {
          // Rasmni buferdan qo'yish (Ctrl+V): skrinshot yoki nusxalangan rasm izohga biriktiriladi.
          const f = Array.from(e.clipboardData.files)[0]
          if (f && tab === 'note') { e.preventDefault(); pick(f) }
        }}
        onDragOver={(e) => { if (tab === 'note' && e.dataTransfer.types.includes('Files')) e.preventDefault() }}
        onDrop={(e) => { const f = e.dataTransfer.files[0]; if (f && tab === 'note') { e.preventDefault(); pick(f) } }}
        autoFocus={focus}
        className="max-h-48 min-h-12 resize-y md:min-h-16 bg-bg dark:bg-bg"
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
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${preset === p.value ? 'bg-accent-subtle text-primary-text ring-1 ring-primary/40 ring-inset' : 'bg-panel-2 text-muted hover:text-text'}`}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPreset('custom')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${preset === 'custom' ? 'bg-accent-subtle text-primary-text ring-1 ring-primary/40 ring-inset' : 'bg-panel-2 text-muted hover:text-text'}`}
            >
              Sana tanlash
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {preset === 'custom' && (
              <Input type="datetime-local" className="w-auto" value={dueAt} onChange={(e) => setDueAt(e.target.value)} required aria-label="Muddat" />
            )}
            <SelectField className="w-auto" value={taskType} onChange={(e) => setTaskType(e.target.value)} aria-label="Vazifa turi">
              <option value="">Turi…</option>
              {taskTypes.data?.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </SelectField>
          </div>
        </div>
      )}
      {error && <div className="mt-2"><ErrorBox error={error} /></div>}
      {(fileError || voice.error) && <p className="mt-1 text-xs text-danger-text">{fileError || voice.error}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {tab === 'note' && (
          <>
          <input ref={fileRef} type="file" className="hidden" onChange={(e) => pick(e.target.files?.[0])} aria-label="Fayl tanlash" />
          <Button type="button" variant="ghost" className="h-10 px-2 text-xs" onClick={() => fileRef.current?.click()} disabled={voice.recording} aria-label="Fayl yoki rasm biriktirish">
            <Paperclip size={15} /> <span className="max-sm:hidden">Fayl yoki rasm</span>
          </Button>
          {voice.supported &&
            (voice.recording ? (
              <Button type="button" variant="outline" className="h-10 border-danger px-2 text-xs text-danger-text" onClick={voice.stop}>
                <Square size={13} className="fill-current" /> To'xtatish · {Math.floor(voice.seconds / 60)}:{String(voice.seconds % 60).padStart(2, '0')}
              </Button>
            ) : (
              <Button type="button" variant="ghost" className="h-10 px-2 text-xs" onClick={voice.start} aria-label="Ovozli xabar yozish">
                <Mic size={15} /> <span className="max-sm:hidden">Ovozli xabar</span>
              </Button>
            ))}
          {file && (
            <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-panel-2 py-1 pl-4 pr-1 text-xs">
              <span className="truncate">{file.name}</span>
              <span className="text-muted">· {Math.max(1, Math.round(file.size / 1024))} KB</span>
              <Button type="button" variant="ghost" className="h-8 w-8 p-0" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = '' }} aria-label="Faylni olib tashlash">
                <X size={14} />
              </Button>
            </span>
          )}
            <label className="flex h-10 items-center gap-2 px-2 text-xs text-muted" title="Tepaga mahkamlash">
              <Checkbox checked={pinned} onCheckedChange={(v) => setPinned(v === true)} />
              <Pin size={12} /> <span className="max-sm:hidden">Mahkamlash</span>
            </label>
          </>
        )}
        <Button className="ml-auto" disabled={pending || voice.recording}>
          {pending ? 'Saqlanmoqda…' : tab === 'note' ? 'Yozish' : "Vazifa qo'yish"}
        </Button>
      </div>
    </form>
  )
}
