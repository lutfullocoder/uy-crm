import { Check, Copy, FileStack, Loader2, Sparkles } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useConfigMutations } from '../../api/config'
import type { Pipeline } from '../../api/types'
import { ErrorBox } from '../../components/ui'
import { SegmentedControl } from '@/components/ui/segmented'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { FormSection } from './common'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/ui/select-field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

const TEMPLATES = [
  { value: 'uy', label: "Ko'chmas mulk", hint: 'Uchrashuv, bron, sotuv etaplari va uy maydonlari' },
  { value: 'kurs', label: "O'quv markazi", hint: 'Sinov darsi, guruhga yozilish etaplari va kurs maydonlari' },
  { value: 'umumiy', label: 'Umumiy savdo', hint: 'Aloqa, taklif, sotuv — har qanday mahsulot uchun' },
] as const

type Mode = 'template' | 'copy' | 'blank'

/** Yangi voronka: soha shablonidan, mavjud voronkadan nusxa yoki bo'sh (Yangi lid → Sotildi / Rad etdi). */
export function NewPipelineSheet({ pipelines, onClose, onCreated }: { pipelines: Pipeline[]; onClose: () => void; onCreated: (id: number) => void }) {
  const m = useConfigMutations<Pipeline>('/config/pipelines/')
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [mode, setMode] = useState<Mode>(pipelines.length ? 'copy' : 'template')
  const [template, setTemplate] = useState<string>('umumiy')
  const [copyFrom, setCopyFrom] = useState<string>(pipelines[0] ? String(pipelines[0].id) : '')

  function submit(e: FormEvent) {
    e.preventDefault()
    const body = { name: name.trim(), ...(mode === 'template' && { template }), ...(mode === 'copy' && { copy_from: Number(copyFrom) }) }
    m.create.mutate(body, {
      onSuccess: (p) => {
        // Ro'yxat qayta yuklanguncha ham yangi voronkaga o'tish mumkin bo'lsin.
        qc.setQueryData<Pipeline[]>(['pipelines'], (old) => (old && !old.some((x) => x.id === p.id) ? [...old, p] : old))
        qc.invalidateQueries({ queryKey: ['leads', 'pipeline-counts'] })
        onCreated(p.id)
        onClose()
      },
    })
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <SheetHeader>
            <SheetTitle>Yangi voronka</SheetTitle>
            <SheetDescription>Alohida sotuv yo'nalishi: o'z etaplari, jamoasi va maydonlari bilan</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <FormSection title="Nomi">
              <Input aria-label="Voronka nomi" placeholder="Masalan: Ingliz tili" value={name} onChange={(e) => setName(e.target.value)} required autoFocus maxLength={120} />
            </FormSection>
            <FormSection title="Qanday boshlanadi">
              <SegmentedControl
                label="Boshlash usuli"
                value={mode}
                onChange={(v) => setMode(v as Mode)}
                items={[
                  { value: 'template', label: <><Sparkles /> Shablon</> },
                  { value: 'copy', label: <><Copy /> Nusxa</> },
                  { value: 'blank', label: <><FileStack /> Bo'sh</> },
                ]}
              />
              {mode === 'template' && (
                <div role="radiogroup" aria-label="Soha shabloni" className="grid gap-2">
                  {TEMPLATES.map((t) => {
                    const on = template === t.value
                    return (
                      <button
                        key={t.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setTemplate(t.value)}
                        className={cn(
                          'flex items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none',
                          on ? 'border-primary bg-accent-subtle' : 'border-line hover:bg-panel-2',
                        )}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{t.label}</span>
                          <span className="block text-xs text-muted">{t.hint}</span>
                        </span>
                        {on && <Check size={16} className="mt-0.5 shrink-0 text-primary-text" aria-hidden />}
                      </button>
                    )
                  })}
                  <p className="text-xs text-muted">Shablon maydonlari faqat shu voronkaga bog'lanadi — boshqa voronkalar o'zgarmaydi.</p>
                </div>
              )}
              {mode === 'copy' && (
                <div>
                  <Label htmlFor="pl-copy" className="mb-1.5">Qaysi voronkadan</Label>
                  <SelectField id="pl-copy" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
                    {pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </SelectField>
                  <p className="mt-1.5 text-xs text-muted">Etaplar, o'tish talablari, majburiy maydonlar va jamoa ko'chiriladi. Lidlar ko'chmaydi.</p>
                </div>
              )}
              {mode === 'blank' && <p className="text-xs text-muted">Uchta etap bilan: «Yangi lid», «Sotildi», «Rad etdi». Qolganini o'zingiz qo'shasiz.</p>}
            </FormSection>
            {m.create.isError && <div className="px-5 pb-4"><ErrorBox error={m.create.error} /></div>}
          </div>
          <SheetFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Bekor</Button>
            <Button className="ml-auto" disabled={m.create.isPending || !name.trim() || (mode === 'copy' && !copyFrom)} aria-busy={m.create.isPending}>
              {m.create.isPending && <Loader2 className="animate-spin" />} Yaratish
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}
