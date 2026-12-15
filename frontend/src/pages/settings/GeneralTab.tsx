import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api } from '../../api/client'
import type { CompanySettings } from '../../api/types'
import { ErrorBox, PageLoader } from '../../components/ui'
import { WEEKDAYS_SHORT } from '../../lib/dates'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

const PRESET_LABELS: Record<string, string> = { uy: "Ko'chmas mulk", kurs: "O'quv markazi", umumiy: 'Umumiy' }

const NUMBERS: { key: keyof CompanySettings; label: string; hint?: string }[] = [
  { key: 'first_call_minutes', label: "Birinchi qo'ng'iroq (daq)", hint: "Yangi lidga shu vaqt ichida qo'ng'iroq qilinmasa ogohlantirish" },
  { key: 'task_reminder_minutes', label: 'Vazifa eslatmasi (daq oldin)' },
  { key: 'overdue_alert_minutes', label: "Kechikish ogohlantirishi (daq)", hint: "Vazifa shuncha kechiksa ROP'ga xabar" },
  { key: 'meeting_reminder_minutes', label: 'Uchrashuv eslatmasi (daq oldin)' },
  { key: 'stale_lead_days', label: 'Eski lid (kun)', hint: "Shuncha kun harakatsiz lid «Eski» bo'ladi" },
  { key: 'booking_days', label: 'Bron muddati (kun)' },
  { key: 'payment_reminder_days', label: "To'lov eslatmasi (kun oldin)" },
]

function Form({ s }: { s: CompanySettings }) {
  const qc = useQueryClient()
  const [f, setF] = useState<CompanySettings>(s)
  const save = useMutation({
    mutationFn: (body: Partial<CompanySettings>) => api<CompanySettings>('/config/settings/', { method: 'PATCH', body }),
    onSuccess: (d) => qc.setQueryData(['config', 'settings'], d),
  })
  const days = (Array.isArray(f.work_days) ? f.work_days : []) as number[]

  function submit(e: FormEvent) {
    e.preventDefault()
    save.mutate(f)
  }

  return (
    <Card asChild><form onSubmit={submit} className="max-w-2xl space-y-4 p-4">
      <div className="rounded-lg border border-border p-3">
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-[var(--primary)]"
            checked={f.realty_enabled ?? true}
            onChange={(e) => setF({ ...f, realty_enabled: e.target.checked })}
          />
          <span>
            <span className="font-medium">Ko'chmas mulk moduli</span>
            <span className="mt-0.5 block text-xs text-muted">
              Kvartira, bron, shaxmatka va mijoz portreti. O'chirilsa sotuv faqat mahsulot bilan yoziladi (kurs, xizmat);
              eski bron va sotuvlar saqlanib qoladi.
            </span>
          </span>
        </label>
        {s.preset && <p className="mt-2 text-xs text-muted">Soha shabloni: {PRESET_LABELS[s.preset] ?? s.preset}</p>}
      </div>
      <div>
        <Label asChild><span className="mb-1.5">Ish kunlari va vaqti</span></Label>
        <div className="mb-2 flex flex-wrap gap-1">
          {WEEKDAYS_SHORT.map((d, i) => (
            <button
              type="button"
              key={d}
              onClick={() => setF({ ...f, work_days: days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort() })}
              className={`h-9 w-11 rounded-lg text-sm font-medium ${days.includes(i) ? 'bg-accent-subtle text-primary-text ring-1 ring-primary/40 ring-inset' : 'bg-panel-2 text-muted hover:text-text'}`}
            >
              {d}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Input type="time" className="w-32" value={f.work_start?.slice(0, 5) ?? ''} onChange={(e) => setF({ ...f, work_start: e.target.value })} aria-label="Ish boshlanishi" />
          <span>—</span>
          <Input type="time" className="w-32" value={f.work_end?.slice(0, 5) ?? ''} onChange={(e) => setF({ ...f, work_end: e.target.value })} aria-label="Ish tugashi" />
        </div>
        <p className="mt-1 text-xs text-muted">Ish vaqtidan tashqari kelgan lidlar ertasi kuni taqsimlanadi.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {NUMBERS.filter((n) => f.realty_enabled !== false || n.key !== 'booking_days').map((n) => (
          <label key={n.key} className="block text-sm">
            <Label asChild><span className="mb-1.5">{n.label}</span></Label>
            <Input  type="number" min={0} value={String(f[n.key] ?? '')} onChange={(e) => setF({ ...f, [n.key]: Number(e.target.value) })} />
            {n.hint && <span className="mt-1 block text-xs text-muted">{n.hint}</span>}
          </label>
        ))}
        <label className="block text-sm">
          <Label asChild><span className="mb-1.5">Maksimal chegirma (%)</span></Label>
          <Input  inputMode="decimal" value={f.max_discount_percent} onChange={(e) => setF({ ...f, max_discount_percent: e.target.value })} />
        </label>
        <label className="block text-sm">
          <Label asChild><span className="mb-1.5">Kunlik hisobot vaqti</span></Label>
          <Input type="time"  value={f.daily_report_time?.slice(0, 5) ?? ''} onChange={(e) => setF({ ...f, daily_report_time: e.target.value })} />
          <span className="mt-1 block text-xs text-muted">ROP'ga Telegram orqali kunlik xulosa</span>
        </label>
      </div>
      {save.isError && <ErrorBox error={save.error} />}
      {save.isSuccess && <div className="text-sm text-success-text">Saqlandi</div>}
      <Button  disabled={save.isPending}>Saqlash</Button>
    </form></Card>
  )
}

export function GeneralTab() {
  const q = useQuery({ queryKey: ['config', 'settings'], queryFn: () => api<CompanySettings>('/config/settings/') })
  if (q.isPending) return <PageLoader />
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />
  return <Form s={q.data} />
}
