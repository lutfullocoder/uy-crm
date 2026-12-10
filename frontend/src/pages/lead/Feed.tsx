import { CheckSquare, ChevronDown, History, MessageSquare, Pin } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useCustomFields } from '../../api/config'
import { useLeadFeed, type FeedFilter } from '../../api/queries'
import type { FeedItem, LeadEvent, Note, Task } from '../../api/types'
import { Empty, ErrorBox, Spinner } from '../../components/ui'
import { Attachment } from '../../components/Attachment'
import { formatFieldValue } from '../../lib/customFields'
import { dateTime, money } from '../../lib/format'
import { Button } from '@/components/ui/button'

function show(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'object' && v && 'name' in v) return String((v as { name: unknown }).name)
  if (typeof v === 'object' && v && 'full_name' in v) return String((v as { full_name: unknown }).full_name)
  return String(v)
}

/** Lid maydonlari nomi (backend `apply_updates` dagi kalitlar). */
const FIELD_LABELS: Record<string, string> = {
  amount: 'Summa',
  currency: 'Valyuta',
  quality: 'Sifat',
  loss_reason: "Yo'qotish sababi",
  loss_comment: "Yo'qotish izohi",
  campaign: 'Kampaniya',
  source: 'Manba',
  responsible: "Mas'ul",
  office_manager: 'Ofis menejeri',
  name: 'Ism',
}
const QUALITY: Record<string, string> = { qualified: 'Sifatli', unqualified: 'Sifatsiz' }

function EventRow({ e }: { e: LeadEvent }) {
  const fields = useCustomFields()
  const d = (e.data ?? {}) as Record<string, unknown>
  const key = typeof d.field === 'string' ? d.field : ''
  const cf = key.startsWith('cf:') ? fields.data?.find((f) => `cf:${f.code}` === key) : undefined
  const fmt = (v: unknown) => {
    if (cf) return formatFieldValue(cf, v)
    if (key === 'quality' && typeof v === 'string') return QUALITY[v] ?? show(v)
    if (key === 'amount' && v != null && v !== '') return money(v as string)
    return show(v)
  }
  const change = 'old' in d || 'new' in d ? `${fmt(d.old)} → ${fmt(d.new)}` : ''
  const label = cf?.name ?? FIELD_LABELS[key] ?? key.replace(/^cf:/, '')
  const extra = key ? `${label}: ` : ''
  const call =
    e.kind === 'call'
      ? [
          d.direction === 'inbound' ? 'Kiruvchi' : d.direction === 'outbound' ? 'Chiquvchi' : '',
          d.status === 'missed' ? 'javobsiz' : d.status === 'answered' ? 'javob berildi' : (d.status as string) || '',
          d.talk_seconds ? `${d.talk_seconds} s` : '',
        ]
          .filter(Boolean)
          .join(', ')
      : ''
  return (
    <div className="flex gap-4">
      <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-panel-2 text-muted">
        <History size={14} />
      </div>
      <div className="min-w-0 flex-1 text-sm">
        <span className="font-medium text-text">{e.kind_display}</span>
        {call && <span className="text-muted"> · {call}</span>}
        {e.kind === 'lead_merged' && (
          <span className="text-muted"> · Lid #{String(d.source_id)}{d.source_name ? ` (${String(d.source_name)})` : ''} shu lidga qo'shildi</span>
        )}
        {change && (
          <span className="text-muted">
            {' '}
            · {extra}
            {change}
          </span>
        )}
        <div className="text-xs text-muted">
          {e.actor?.full_name ?? 'Tizim'} · {dateTime(e.created_at)}
        </div>
      </div>
    </div>
  )
}

export function NoteRow({ n }: { n: Note }) {
  return (
    <div className="flex gap-4">
      <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary-text">
        <MessageSquare size={14} />
      </div>
      <div className="min-w-0 flex-1 rounded-lg bg-panel-2 px-4 py-2 text-sm">
        <div className="mb-1 flex items-center gap-2 text-xs text-muted">
          <span className="font-medium text-muted">{n.author?.full_name ?? '—'}</span>
          {dateTime(n.created_at)}
          {n.is_pinned && <Pin size={12} className="text-warning-text" />}
        </div>
        {n.text && <div className="whitespace-pre-wrap break-words">{n.text}</div>}
        {n.file_url && <Attachment path={n.file_url} name={n.file_name} kind={n.kind} />}
      </div>
    </div>
  )
}

function TaskRow({ t }: { t: Task }) {
  const done = !!t.completed_at
  return (
    <div className="flex gap-4">
      <div
        className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
          done ? 'bg-success/15 text-success-text' : t.is_overdue ? 'bg-danger/15 text-danger-text' : 'bg-warning/15 text-warning-text'
        }`}
      >
        <CheckSquare size={14} />
      </div>
      <div className="min-w-0 flex-1 text-sm">
        <span className={`font-medium ${done ? 'text-muted line-through' : 'text-text'}`}>{t.task_type?.name ?? 'Vazifa'}</span>
        <span className="text-muted"> · {done ? 'bajarildi' : 'muddat'} {dateTime(done ? t.completed_at! : t.due_at)}</span>
        {t.text && <div className={`text-muted ${done ? 'line-through' : ''}`}>{t.text}</div>}
        {done && t.result && <div className="text-xs text-success-text">Natija: {t.result}</div>}
        <div className="text-xs text-muted">
          {t.created_by?.full_name ?? '—'} → {t.responsible?.full_name ?? '—'} · {dateTime(t.created_at)}
        </div>
      </div>
    </div>
  )
}

function Item({ item }: { item: FeedItem }) {
  if (item.type === 'note') return <NoteRow n={item.data as Note} />
  if (item.type === 'task') return <TaskRow t={item.data as Task} />
  return <EventRow e={item.data as LeadEvent} />
}

const FILTERS: [FeedFilter, string][] = [
  ['', 'Hammasi'],
  ['notes', 'Izohlar'],
  ['tasks', 'Vazifalar'],
  ['calls', "Qo'ng'iroqlar"],
  ['system', 'Tizim'],
]

type Row = { key: string; items: FeedItem[] }

/** Bir xodimning bir daqiqa ichidagi tizim voqealari bitta qatorga yig'iladi (masalan lid yaratilishi va teglar). */
function groupRows(items: FeedItem[]): Row[] {
  const rows: Row[] = []
  const keyOf = (it: FeedItem) => `${it.type}-${(it.data as { id?: number }).id}-${it.at}`
  for (const it of items) {
    const e = it.type === 'event' ? (it.data as LeadEvent) : null
    const last = rows.at(-1)
    const prev = last?.items.at(-1)
    const pe = prev?.type === 'event' ? (prev.data as LeadEvent) : null
    if (e && pe && e.kind !== 'call' && pe.kind !== 'call' && (e.actor?.id ?? 0) === (pe.actor?.id ?? 0)
        && Math.abs(new Date(prev!.at).getTime() - new Date(it.at).getTime()) < 60_000) {
      last!.items.push(it)
    } else {
      rows.push({ key: keyOf(it), items: [it] })
    }
  }
  return rows
}

function GroupRow({ row }: { row: Row }) {
  const [open, setOpen] = useState(false)
  if (row.items.length === 1) return <Item item={row.items[0]} />
  return (
    <div className="space-y-2">
      <Item item={row.items[0]} />
      {open ? row.items.slice(1).map((it, i) => <Item key={i} item={it} />) : (
        <button className="ml-11 flex items-center gap-1 text-xs text-muted hover:text-text" onClick={() => setOpen(true)} aria-expanded={false}>
          <ChevronDown size={12} /> Yana {row.items.length - 1} ta voqea
        </button>
      )}
    </div>
  )
}

export function Feed({ leadId }: { leadId: number }) {
  const [only, setOnly] = useState<FeedFilter>('')
  const q = useLeadFeed(leadId, only)
  const sentinel = useRef<HTMLDivElement>(null)
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = q
  // Pastga yetganda keyingi 50 ta o'zi yuklanadi.
  useEffect(() => {
    const el = sentinel.current
    if (!el || !hasNextPage) return
    const io = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && !isFetchingNextPage) fetchNextPage()
    })
    io.observe(el)
    return () => io.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  const tabs = (
    <Tabs value={only} onValueChange={(v) => setOnly(v as FeedFilter)}>
      <TabsList className="max-w-full justify-start overflow-x-auto" aria-label="Lenta filtri">
        {FILTERS.map(([key, label]) => (
          <TabsTrigger key={key || 'all'} value={key} className="flex-none px-3 text-xs">
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
  if (q.isPending) return <div className="space-y-4">{tabs}<Spinner className="mx-auto my-6" /></div>
  if (q.isError) return <div className="space-y-4">{tabs}<ErrorBox error={q.error} onRetry={() => q.refetch()} /></div>
  const pinned = only === '' || only === 'notes' ? (q.data.pages[0]?.pinned ?? []) : []
  const items = q.data.pages.flatMap((p) => p.items)

  return (
    <div className="space-y-4">
      {tabs}
      {pinned.length > 0 && (
        <div className="space-y-2 rounded-lg border border-warning/40 bg-warning/15 p-4">
          <div className="flex items-center gap-1 text-xs font-medium text-warning-text">
            <Pin size={12} /> Mahkamlangan
          </div>
          {pinned.map((n) => (
            <NoteRow key={n.id} n={n} />
          ))}
        </div>
      )}
      <div className="space-y-4">
        {groupRows(items).map((row) => (
          <GroupRow key={row.key} row={row} />
        ))}
      </div>
      {!items.length && (only ? <Empty>Bu turda yozuv yo'q</Empty> : <Empty hint="Yuqoridagi maydonda birinchi izohni yozing yoki vazifa qo'ying.">Hali hech narsa yo'q</Empty>)}
      <div ref={sentinel} aria-hidden />
      {q.hasNextPage && (
        <Button variant="ghost" className="w-full text-xs" onClick={() => q.fetchNextPage()} disabled={q.isFetchingNextPage}>
          {q.isFetchingNextPage ? 'Yuklanmoqda…' : 'Oldingilarini ko‘rsatish'}
        </Button>
      )}
    </div>
  )
}
