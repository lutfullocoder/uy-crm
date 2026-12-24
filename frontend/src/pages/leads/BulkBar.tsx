import { useMutation, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../api/client'
import { useConfigList } from '../../api/config'
import { useOfficeManagers, useTaskTypes, useUsers } from '../../api/queries'
import type { DuePreset, Stage, Tag, User } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { ErrorBox, Modal } from '../../components/ui'
import { DUE_PRESETS } from '../../lib/stageRules'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { SelectField } from '@/components/ui/select-field'

type Action = 'move' | 'add_tag' | 'remove_tag' | 'task' | 'assign' | 'assign_office'
type Result = { updated: number; failed?: { id: number; title: string; detail: string }[] }

const LABELS: Record<Action, string> = {
  move: "Etapni o'zgartirish",
  add_tag: "Teg qo'shish",
  remove_tag: 'Tegni olib tashlash',
  task: "Vazifa qo'yish",
  assign: "Mas'ul operatorni almashtirish",
  assign_office: 'Ofis menejerini almashtirish',
}

/** TZ 3.5 ommaviy amallar: ro'yxatda belgilangan lidlar ustida bitta amal. */
export function BulkBar({ ids, stages, onClear }: { ids: number[]; stages: Stage[]; onClear: () => void }) {
  const { hasRole } = useAuth()
  const isRop = hasRole('rop')
  const [action, setAction] = useState<Action | null>(null)
  // Hamma voronka birga ko'ringanda (stages bo'sh) etapni ommaviy almashtirib bo'lmaydi.
  const actions: Action[] = [...(stages.length ? (['move'] as Action[]) : []), 'add_tag', 'remove_tag', 'task', ...(isRop ? (['assign', 'assign_office'] as Action[]) : [])]

  return (
    <>
      <div className="sticky top-0 z-10 mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-primary/40 bg-accent-subtle px-4 py-2 text-sm" role="region" aria-label="Ommaviy amallar">
        <span className="font-medium">{ids.length} ta tanlandi</span>
        <div className="flex flex-wrap gap-1">
          {actions.map((a) => (
            <Button key={a} variant="outline" className="h-10 bg-panel px-2 text-xs" onClick={() => setAction(a)}>
              {LABELS[a]}
            </Button>
          ))}
        </div>
        <Button variant="ghost" className="ml-auto h-10 px-2 text-xs" onClick={onClear}>
          <X size={14} /> Bekor qilish
        </Button>
      </div>
      {action && <BulkDialog action={action} ids={ids} stages={stages} onClose={() => setAction(null)} onDone={onClear} />}
    </>
  )
}

function BulkDialog({ action, ids, stages, onClose, onDone }: { action: Action; ids: number[]; stages: Stage[]; onClose: () => void; onDone: () => void }) {
  const qc = useQueryClient()
  const tags = useConfigList<Tag>('/config/tags/')
  const users = useUsers(action === 'assign')
  const oms = useOfficeManagers()
  const taskTypes = useTaskTypes()
  const [value, setValue] = useState('')
  const [text, setText] = useState('')
  const [preset, setPreset] = useState<DuePreset>('today')
  const [taskType, setTaskType] = useState('')

  const run = useMutation({
    mutationFn: () => {
      if (action === 'task')
        return api<Result>('/tasks/bulk/', {
          method: 'POST',
          body: { leads: ids, text: text.trim(), due_preset: preset, task_type: taskType ? Number(taskType) : null },
        })
      const key = action === 'move' ? 'stage' : action.endsWith('tag') ? 'tag' : 'user'
      return api<Result>('/leads/bulk/', { method: 'POST', body: { ids, action, [key]: Number(value) } })
    },
    onSuccess: (r) => {
      ;['leads', 'lead', 'tasks'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
      if (!r.failed?.length) {
        onDone()
        onClose()
      }
    },
  })

  const operators = (users.data?.results ?? []).filter((u: User) => u.role === 'operator')
  const options =
    action === 'move'
      ? stages.map((s) => ({ id: s.id, name: s.name }))
      : action.endsWith('tag')
        ? (tags.data ?? []).filter((t) => t.is_active !== false).map((t) => ({ id: t.id, name: t.name }))
        : action === 'assign'
          ? operators.map((u) => ({ id: u.id, name: u.full_name }))
          : (oms.data ?? []).map((u) => ({ id: u.id, name: u.full_name }))
  const ready = action === 'task' || !!value
  const result = run.data

  return (
    <Modal title={`${LABELS[action]} · ${ids.length} ta lid`} onClose={onClose}>
      <form
        className="space-y-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault()
          if (ready) run.mutate()
        }}
      >
        {action === 'task' ? (
          <>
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
            </div>
            <SelectField  value={taskType} onChange={(e) => setTaskType(e.target.value)} aria-label="Vazifa turi">
              <option value="">Turi…</option>
              {taskTypes.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </SelectField>
            <Textarea className="min-h-16" placeholder="Vazifa matni (ixtiyoriy)" value={text} onChange={(e) => setText(e.target.value)} />
            <p className="text-xs text-muted">Vazifa har lidning mas'uliga qo'yiladi. Yopilgan lidlarga qo'yilmaydi.</p>
          </>
        ) : (
          <>
            <SelectField  value={value} onChange={(e) => setValue(e.target.value)} required aria-label="Tanlang">
              <option value="">Tanlang…</option>
              {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </SelectField>
            {action === 'move' && (
              <p className="text-xs text-muted">Har lid uchun etap shartlari tekshiriladi: sharti bajarilmagan lid o'tmaydi va pastda sababi bilan ko'rsatiladi.</p>
            )}
          </>
        )}
        {run.isError && <ErrorBox error={run.error} />}
        {result && (
          <div className={`rounded-lg p-4 ${result.failed?.length ? 'bg-warning/12' : 'bg-success/12'}`}>
            <div className="font-medium">{result.updated} ta lid yangilandi{result.failed?.length ? `, ${result.failed.length} tasi o'tmadi:` : ''}</div>
            {!!result.failed?.length && (
              <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-y-auto pl-6 text-xs">
                {result.failed.map((f) => (
                  <li key={f.id}>
                    <a className="font-medium text-primary-text hover:underline" href={`/leads/${f.id}`} target="_blank" rel="noreferrer">{f.title}</a> — {f.detail}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => { if (result) onDone(); onClose() }}>
            {result ? 'Yopish' : 'Bekor qilish'}
          </Button>
          {!result && (
            <Button  disabled={!ready || run.isPending}>
              {run.isPending ? 'Bajarilmoqda…' : 'Bajarish'}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  )
}
