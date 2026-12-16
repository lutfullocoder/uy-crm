import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Phone } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { api } from '../../api/client'
import { useOriginate } from '../../api/deals'
import { useTaskTypes } from '../../api/queries'
import type { Call, Lead, Paginated } from '../../api/types'
import { ErrorBox, Modal } from '../../components/ui'
import { phone as fmtPhone } from '../../lib/format'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'

const WATCH_LIMIT_MS = 10 * 60_000 // PBX "tugadi" xabarini yubormasa ham tugma osilib qolmasin

const NEXT: [string, string][] = [
  ['', "Vazifa qo'ymaslik"],
  ['1h', '1 soatdan keyin qayta qo’ng’iroq'],
  ['today', 'Bugun kechqurun'],
  ['tomorrow', 'Ertaga'],
]

/** Qo'ng'iroq tugagach: natija izohi va keyingi vazifa (kartochka TZ 9). Yopib qo'yish mumkin. */
function AfterCallDialog({ lead, call, onClose }: { lead: Lead; call: Call; onClose: () => void }) {
  const qc = useQueryClient()
  const types = useTaskTypes()
  const [text, setText] = useState('')
  const [next, setNext] = useState(call.status === 'answered' ? '' : '1h')
  const save = useMutation({
    mutationFn: async () => {
      if (text.trim()) await api('/notes/', { method: 'POST', body: { lead: lead.id, text: `Qo'ng'iroq natijasi: ${text.trim()}` } })
      if (next) {
        const callType = types.data?.find((t) => t.name.toLowerCase() === "qo'ng'iroq")
        await api('/tasks/', {
          method: 'POST',
          body: { lead: lead.id, due_preset: next, text: 'Qayta qo’ng’iroq qilish', task_type: callType?.id },
        })
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['lead', lead.id] })
      qc.invalidateQueries({ queryKey: ['tasks'] })
      onClose()
    },
  })
  const answered = call.status === 'answered'

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!text.trim() && !next) return onClose()
    save.mutate()
  }

  return (
    <Modal title="Qo'ng'iroq tugadi" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">
          {fmtPhone(call.phone)} · {answered ? `suhbat ${call.talk_seconds} s` : 'javob bermadi'}
        </p>
        <div>
          <Label className="mb-1.5" htmlFor="call-result">Natija (ixtiyoriy)</Label>
          <Textarea id="call-result" className="min-h-20" placeholder="Nima kelishildi?" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
        </div>
        <fieldset>
          <Label asChild><legend className="mb-1.5">Keyingi qadam</legend></Label>
          <div className="flex flex-wrap gap-2">
            {NEXT.map(([key, label]) => (
              <Button key={key || 'none'} type="button" aria-pressed={next === key} onClick={() => setNext(key)}
                variant={next === key ? 'selected' : 'outline'}>
                {label}
              </Button>
            ))}
          </div>
        </fieldset>
        {save.isError && <ErrorBox error={save.error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Yopish</Button>
          <Button  disabled={save.isPending}>{save.isPending ? 'Saqlanmoqda…' : 'Saqlash'}</Button>
        </div>
      </form>
    </Modal>
  )
}

/** Sarlavhadagi "Qo'ng'iroq" tugmasi: bir nechta raqamda qaysi biriga so'raydi, qo'ng'iroq davomida
 *  "davom etmoqda" holatida turadi va tugagach natija oynasini ochadi. */
export function CallButton({ lead, block = false, compact = false, className }: { lead: Lead; block?: boolean; compact?: boolean; className?: string }) {
  const originate = useOriginate()
  const phones = lead.contact.phones
  const [since, setSince] = useState<number | null>(null)
  const [ended, setEnded] = useState<Call | null>(null)
  const seen = useRef<Set<number>>(new Set())

  const calls = useQuery({
    queryKey: ['calls', lead.id, 'watch'],
    queryFn: () => api<Paginated<Call>>('/telephony/calls/', { query: { lead: lead.id, direction: 'outbound' } }),
    enabled: since !== null,
    refetchInterval: 4000,
  })

  useEffect(() => {
    if (since === null) return
    const timer = window.setTimeout(() => setSince(null), WATCH_LIMIT_MS)
    return () => window.clearTimeout(timer)
  }, [since])

  useEffect(() => {
    if (since === null || !calls.data) return
    // Bosilgandan keyin boshlangan va tugagan qo'ng'iroq (soat farqi uchun 30 s zaxira).
    const done = calls.data.results.find(
      (c) => c.ended_at && new Date(c.started_at).getTime() >= since - 30_000 && !seen.current.has(c.id),
    )
    if (done) {
      seen.current.add(done.id)
      setSince(null)
      setEnded(done)
    }
  }, [calls.data, since])

  function start(p?: string) {
    originate.mutate({ lead: lead.id, phone: p }, { onSuccess: () => setSince(Date.now()) })
  }

  if (!phones.length) return null
  const busy = originate.isPending || since !== null
  const trigger = compact ? (
    // Ro'yxat qatoridagi ixcham tugma: faqat ikonka
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={since !== null ? "Qo'ng'iroq davom etmoqda" : `Qo'ng'iroq: ${lead.name || fmtPhone(phones[0])}`}
      title="Qo'ng'iroq qilish"
      className={className}
      disabled={busy}
      onClick={phones.length > 1 ? undefined : () => start(phones[0])}
    >
      <Phone className={since !== null ? 'text-success-text' : undefined} />
    </Button>
  ) : (
    <Button
      className={block ? "w-full" : undefined}
      size={block ? "default" : "sm"}
      title="onlinePBX orqali qo'ng'iroq: avval sizning telefoningiz jiringlaydi"
      aria-label={since !== null ? "Qo'ng'iroq davom etmoqda" : "Qo'ng'iroq qilish"}
      disabled={busy}
      onClick={phones.length > 1 ? undefined : () => start(phones[0])}
    >
      <Phone size={16} />{' '}
      <span className={block ? undefined : "hidden sm:inline"}>
        {originate.isPending ? 'Ulanmoqda…' : since !== null ? "Qo'ng'iroq davom etmoqda" : "Qo'ng'iroq"}
      </span>
    </Button>
  )
  return (
    <div className={block ? "relative w-full" : "relative"}>
      {phones.length > 1 ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="text-xs font-normal text-muted">Qaysi raqamga?</DropdownMenuLabel>
            {phones.map((p, i) => (
              <DropdownMenuItem key={p} className="justify-between" onSelect={() => start(p)}>
                {fmtPhone(p)} <span className="text-xs text-muted">{i === 0 ? 'asosiy' : "qo'shimcha"}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        trigger
      )}
      {originate.isError && (
        <div className="absolute right-0 top-11 z-40 w-72 space-y-2 rounded-lg bg-panel p-2 shadow-lg">
          <ErrorBox error={originate.error} />
          <a href={`tel:${phones[0]}`} data-slot="button" className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}>Telefondan qo'ng'iroq</a>
        </div>
      )}
      {ended && <AfterCallDialog lead={lead} call={ended} onClose={() => setEnded(null)} />}
    </div>
  )
}
