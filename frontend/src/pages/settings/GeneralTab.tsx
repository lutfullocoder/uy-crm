import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Loader2 } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { api } from '../../api/client'
import type { CompanySettings } from '../../api/types'
import { ErrorBox, Skeleton } from '../../components/ui'
import { WEEKDAYS_SHORT } from '../../lib/dates'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { useUnsavedGuard } from '../../lib/useUnsavedGuard'

const PRESET_LABELS: Record<string, string> = { uy: "Ko'chmas mulk", kurs: "O'quv markazi", umumiy: 'Umumiy' }

type NumKey =
  | 'first_call_minutes'
  | 'task_reminder_minutes'
  | 'overdue_alert_minutes'
  | 'stale_lead_days'
  | 'meeting_reminder_minutes'
  | 'booking_days'
  | 'payment_reminder_days'

type NumRow = { key: NumKey; label: string; hint: string; unit: 'daq' | 'kun'; realtyOnly?: boolean }

const LEAD_ROWS: NumRow[] = [
  { key: 'first_call_minutes', label: "Birinchi qo'ng'iroq", hint: "Taqsimlangan lidga shu muddatli qo'ng'iroq vazifasi qo'yiladi", unit: 'daq' },
  { key: 'task_reminder_minutes', label: 'Vazifa eslatmasi', hint: 'Vazifa vaqtidan shuncha oldin eslatiladi', unit: 'daq' },
  { key: 'overdue_alert_minutes', label: 'Kechikish ogohlantirishi', hint: "Vazifa shuncha kechiksa ROP'ga xabar boradi", unit: 'daq' },
  { key: 'stale_lead_days', label: 'Eski lid', hint: "Shuncha kun harakatsiz lid «Eski» bo'ladi", unit: 'kun' },
]

const SALES_ROWS: NumRow[] = [
  { key: 'meeting_reminder_minutes', label: 'Uchrashuv eslatmasi', hint: 'Uchrashuvdan shuncha oldin eslatiladi', unit: 'daq' },
  { key: 'booking_days', label: 'Bron muddati', hint: "Bron shu muddatga qo'yiladi; uzunrog'ini faqat ROP qo'ya oladi", unit: 'kun', realtyOnly: true },
  { key: 'payment_reminder_days', label: "To'lov eslatmasi", hint: "To'lov sanasidan shuncha kun oldin eslatiladi", unit: 'kun' },
]

/** Bitta sozlama qatori: chapda nom va izoh, o'ngda boshqaruv. */
function Row({ label, hint, htmlFor, inline, children }: { label: string; hint?: ReactNode; htmlFor?: string; inline?: boolean; children: ReactNode }) {
  return (
    <div className={cn('flex px-4 py-3.5 sm:items-center sm:justify-between sm:gap-6', inline ? 'items-center justify-between gap-4' : 'flex-col gap-2.5 sm:flex-row')}>
      <div className="min-w-0">
        {htmlFor ? <label htmlFor={htmlFor} className="text-sm font-medium">{label}</label> : <div className="text-sm font-medium">{label}</div>}
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
      <div className={cn('shrink-0', !inline && 'max-sm:w-full')}>{children}</div>
    </div>
  )
}

/** Sozlamalar guruhi: sarlavha va qatorlar bitta kartada. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="px-1 text-xs font-medium text-muted">{title}</h3>
      <Card className="divide-y divide-line-soft overflow-hidden">{children}</Card>
    </section>
  )
}

/** Birlik yozilgan son maydoni: «15 daq», «30 kun». */
function UnitInput({ id, value, unit, onChange }: { id: string; value: number | string | undefined; unit: string; onChange: (v: string) => void }) {
  return (
    <div className="relative w-28">
      <Input id={id} type="number" min={0} inputMode="numeric" className="pr-11 tabular-nums" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted" aria-hidden>{unit}</span>
    </div>
  )
}

function Form({ s }: { s: CompanySettings }) {
  const qc = useQueryClient()
  const [f, setF] = useState<CompanySettings>(s)
  const [saved, setSaved] = useState(false)
  const save = useMutation({
    mutationFn: (body: Partial<CompanySettings>) => api<CompanySettings>('/config/settings/', { method: 'PATCH', body }),
    onSuccess: (d) => {
      qc.setQueryData(['config', 'settings'], d)
      setF(d)
      setSaved(true)
    },
  })
  const dirty = JSON.stringify(f) !== JSON.stringify(s)
  // Bo'lim almashtirish faqat ?tab= ni o'zgartiradi — shuning uchun query ham kuzatiladi.
  useUnsavedGuard(dirty && !save.isPending, "Umumiy sozlamalardagi o'zgarishlar saqlanmaydi.", { search: true })
  const days = (Array.isArray(f.work_days) ? f.work_days : []) as number[]
  const realty = f.realty_enabled ?? true

  useEffect(() => {
    if (!saved) return
    const t = setTimeout(() => setSaved(false), 2500)
    return () => clearTimeout(t)
  }, [saved])

  function set(patch: Partial<CompanySettings>) {
    setSaved(false)
    setF((prev) => ({ ...prev, ...patch }))
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    save.mutate(f)
  }

  const numRow = (n: NumRow) => (
    <Row inline key={n.key} label={n.label} hint={n.hint} htmlFor={`gs-${n.key}`}>
      <UnitInput id={`gs-${n.key}`} unit={n.unit} value={f[n.key]} onChange={(v) => set({ [n.key]: Number(v) })} />
    </Row>
  )

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-6">
      <Group title="Modullar">
        <Row
          inline
          label="Ko'chmas mulk"
          htmlFor="gs-realty"
          hint={<>
            Kvartira, bron, shaxmatka va mijoz portreti. O'chirilsa sotuv faqat mahsulot bilan yoziladi; eski bron va sotuvlar saqlanadi.
            {s.preset && <span className="mt-1 block text-faint">Soha shabloni: {PRESET_LABELS[s.preset] ?? s.preset}</span>}
          </>}
        >
          <Switch id="gs-realty" checked={realty} onCheckedChange={(v) => set({ realty_enabled: v })} />
        </Row>
      </Group>

      <Group title="Ish vaqti">
        <Row label="Ish kunlari" hint="Ish vaqtidan tashqari kelgan lidlar keyingi ish kuni taqsimlanadi">
          <div className="grid grid-cols-7 gap-1 sm:flex" role="group" aria-label="Ish kunlari">
            {WEEKDAYS_SHORT.map((d, i) => {
              const on = days.includes(i)
              return (
                <button
                  type="button"
                  key={d}
                  aria-pressed={on}
                  onClick={() => set({ work_days: on ? days.filter((x) => x !== i) : [...days, i].sort() })}
                  className={cn(
                    'h-9 rounded-md sm:h-8 sm:w-10 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none',
                    on ? 'bg-accent-subtle font-medium text-primary-text ring-1 ring-primary/40 ring-inset' : 'bg-panel-2 text-muted hover:text-text',
                  )}
                >
                  {d}
                </button>
              )
            })}
          </div>
        </Row>
        <Row label="Ish soatlari" htmlFor="gs-work-start">
          <div className="flex items-center gap-2">
            <Input id="gs-work-start" type="time" className="w-28 tabular-nums" value={f.work_start?.slice(0, 5) ?? ''} onChange={(e) => set({ work_start: e.target.value })} aria-label="Ish boshlanishi" />
            <span className="text-muted" aria-hidden>—</span>
            <Input type="time" className="w-28 tabular-nums" value={f.work_end?.slice(0, 5) ?? ''} onChange={(e) => set({ work_end: e.target.value })} aria-label="Ish tugashi" />
          </div>
        </Row>
      </Group>

      <Group title="Lidlar va vazifalar">{LEAD_ROWS.map(numRow)}</Group>

      <Group title="Uchrashuv va sotuv">
        {SALES_ROWS.filter((n) => realty || !n.realtyOnly).map(numRow)}
        <Row inline label="Maksimal chegirma" hint="Bundan katta chegirmani faqat ROP bera oladi" htmlFor="gs-discount">
          <UnitInput id="gs-discount" unit="%" value={f.max_discount_percent} onChange={(v) => set({ max_discount_percent: v })} />
        </Row>
      </Group>

      <Group title="Hisobot">
        <Row inline label="Kunlik hisobot vaqti" hint="Shu vaqtda ROP'ga Telegram orqali kunlik xulosa boradi" htmlFor="gs-report">
          <Input id="gs-report" type="time" className="w-28 tabular-nums" value={f.daily_report_time?.slice(0, 5) ?? ''} onChange={(e) => set({ daily_report_time: e.target.value })} />
        </Row>
      </Group>

      {save.isError && <ErrorBox error={save.error} />}

      {/* Saqlash paneli: faqat o'zgarish bo'lsa yoki hozirgina saqlangan bo'lsa */}
      {(dirty || saved) && (
        <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-xl border border-line bg-elevated px-4 py-2.5 shadow-lg" role="status">
          {dirty ? (
            <>
              <span className="text-sm text-muted">Saqlanmagan o'zgarishlar bor</span>
              <div className="flex gap-2">
                <Button type="button" variant="ghost" size="sm" disabled={save.isPending} onClick={() => setF(s)}>Bekor qilish</Button>
                <Button size="sm" disabled={save.isPending} aria-busy={save.isPending}>
                  {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
                  {save.isPending ? 'Saqlanmoqda…' : 'Saqlash'}
                </Button>
              </div>
            </>
          ) : (
            <span className="flex items-center gap-2 text-sm text-success-text"><Check size={16} aria-hidden /> Saqlandi</span>
          )}
        </div>
      )}
    </form>
  )
}

export function GeneralTab() {
  const q = useQuery({ queryKey: ['config', 'settings'], queryFn: () => api<CompanySettings>('/config/settings/') })
  if (q.isPending) return <div className="max-w-3xl"><Skeleton lines={8} /></div>
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />
  return <Form s={q.data} />
}
