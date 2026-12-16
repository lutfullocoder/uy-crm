import { CheckSquare, ChevronDown, History, MessageSquare, PhoneCall, Pin } from 'lucide-react'
import { Fragment, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useCustomFields } from '../../api/config'
import { useLeadFeed, useLeadTasks, type FeedFilter } from '../../api/queries'
import type { FeedItem, LeadEvent, Note, Task } from '../../api/types'
import { Empty, ErrorBox, Spinner } from '../../components/ui'
import { Attachment } from '../../components/Attachment'
import { TaskItem } from '../../components/TaskItem'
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
        {e.kind === 'call' ? <PhoneCall size={14} /> : <History size={14} />}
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
      <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-subtle text-primary-text">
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
          done ? 'bg-success/12 text-success-text' : t.is_overdue ? 'bg-danger/10 text-danger-text' : 'bg-warning/12 text-warning-text'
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

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']

/** Sana ajratgichi: «Bugun», «Kecha» yoki «12-dekabr» (boshqa yil bo'lsa yili bilan). */
function dayLabel(iso: string): string {
  const d = new Date(iso)
  const today = new Date()
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((start(today) - start(d)) / 86_400_000)
  if (diff === 0) return 'Bugun'
  if (diff === 1) return 'Kecha'
  const base = `${d.getDate()}-${MONTHS[d.getMonth()]}`
  return d.getFullYear() === today.getFullYear() ? base : `${base} ${d.getFullYear()}`
}
const dayKey = (iso: string) => new Date(iso).toDateString()

/**
 * amoCRM uslubidagi lenta: eskilari tepada, yangilari pastda (yozish paneli yonida).
 * Tepaga aylantirganda oldingi 50 ta o'zi yuklanadi; ochiq vazifalar lenta oxirida turadi.
 */
export function Feed({ leadId, onAddTask, focusTask, actions }: {
  leadId: number
  /** Filtr qatorining o'ng tomoni: tezkor bo'limlar va qo'ng'iroq tugmasi. */
  actions?: ReactNode
  onAddTask?: () => void
  /** Sarlavhadagi «Keyingi» bosilganda: shu vazifa ochiladi (n — har bosishda oshadi). */
  focusTask?: { id: number; n: number }
}) {
  const [only, setOnly] = useState<FeedFilter>('')
  // «Keyingi» bosilganda vazifalar ko'rinmaydigan filtr tanlangan bo'lsa — «Hammasi» ga qaytadi.
  const [seenFocus, setSeenFocus] = useState(focusTask?.n ?? 0)
  if ((focusTask?.n ?? 0) !== seenFocus) {
    setSeenFocus(focusTask?.n ?? 0)
    if (only !== '' && only !== 'tasks') setOnly('')
  }
  const q = useLeadFeed(leadId, only)
  const tasks = useLeadTasks(leadId)
  const scroller = useRef<HTMLDivElement>(null)
  const sentinel = useRef<HTMLDivElement>(null)
  const olderFrom = useRef<{ height: number; top: number } | null>(null)
  const lastKey = useRef<string | null>(null)
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = q

  const loadOlder = useCallback(() => {
    const el = scroller.current
    if (!el || !hasNextPage || isFetchingNextPage) return
    olderFrom.current = { height: el.scrollHeight, top: el.scrollTop }
    fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  // Tepaga yetganda oldingi 50 ta o'zi yuklanadi.
  useEffect(() => {
    const el = sentinel.current
    if (!el || !hasNextPage) return
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && loadOlder(), { root: scroller.current })
    io.observe(el)
    return () => io.disconnect()
  }, [hasNextPage, loadOlder])

  const pages = q.data?.pages
  const newest = pages?.[0]?.items[0]
  const newestKey = newest ? `${only}-${newest.type}-${(newest.data as { id?: number }).id}-${newest.at}` : `${only}-empty`
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el || !pages) return
    if (olderFrom.current) {
      // Oldingilar tepaga qo'shildi — ko'rinib turgan joy siljimaydi.
      el.scrollTop = el.scrollHeight - olderFrom.current.height + olderFrom.current.top
      olderFrom.current = null
      return
    }
    if (lastKey.current === newestKey) return
    // Birinchi ochilganda yoki yangi yozuv kelganda (pastga yaqin bo'lsa) — oxiriga tushadi.
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160
    if (lastKey.current === null || !lastKey.current.startsWith(`${only}-`) || nearBottom) el.scrollTop = el.scrollHeight
    lastKey.current = newestKey
  }, [pages, newestKey, only])

  const pinned = only === '' || only === 'notes' ? (pages?.[0]?.pinned ?? []) : []
  const items = (pages ?? []).flatMap((p) => p.items).slice().reverse()
  const rows = groupRows(items)
  const openTasks = only === '' || only === 'tasks' ? (tasks.data?.results ?? []) : []

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-panel px-4 py-2 md:flex-nowrap md:px-6">
        <Tabs value={only} onValueChange={(v) => { lastKey.current = null; setOnly(v as FeedFilter) }} className="min-w-0 max-md:w-full">
          <TabsList className="max-w-full justify-start overflow-x-auto" aria-label="Lenta filtri">
            {FILTERS.map(([key, label]) => (
              <TabsTrigger key={key || 'all'} value={key} className="flex-none px-3 text-xs">
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {actions}
      </div>

      {pinned.length > 0 && (
        <details className="shrink-0 border-b border-warning/25 bg-warning/10 px-4 py-2">
          <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-medium text-warning-text">
            <Pin size={12} /> Mahkamlangan ({pinned.length})
          </summary>
          <div className="mt-2 max-h-56 space-y-2 overflow-y-auto">
            {pinned.map((n) => (
              <NoteRow key={n.id} n={n} />
            ))}
          </div>
        </details>
      )}

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-6" aria-live="polite">
        {q.isPending && <Spinner className="mx-auto my-6" />}
        {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
        {q.data && (
          <>
            <div ref={sentinel} aria-hidden />
            {q.hasNextPage && (
              <Button variant="ghost" className="mb-2 w-full text-xs" onClick={loadOlder} disabled={q.isFetchingNextPage}>
                {q.isFetchingNextPage ? 'Yuklanmoqda…' : 'Oldingilarini ko‘rsatish'}
              </Button>
            )}
            {!items.length && (only ? <Empty>Bu turda yozuv yo'q</Empty> : <Empty hint="Pastdagi maydonda birinchi izohni yozing yoki vazifa qo'ying.">Hali hech narsa yo'q</Empty>)}
            <div className="space-y-4">
              {rows.map((row, i) => {
                const at = row.items[0].at
                const newDay = i === 0 || dayKey(rows[i - 1].items[0].at) !== dayKey(at)
                return (
                  <Fragment key={row.key}>
                    {newDay && (
                      <div className="flex items-center gap-3 pt-2 text-xs text-faint" role="separator">
                        <span className="h-px flex-1 bg-line" />
                        <span className="font-medium">{dayLabel(at)}</span>
                        <span className="h-px flex-1 bg-line" />
                      </div>
                    )}
                    <GroupRow row={row} />
                  </Fragment>
                )
              })}
            </div>
            {(only === '' || only === 'tasks') && (
              <div className="mt-6 space-y-2">
                <div className="flex items-center gap-3 text-xs text-faint" role="separator">
                  <span className="h-px flex-1 bg-line" />
                  <span className="font-medium">Rejadagi vazifalar</span>
                  <span className="h-px flex-1 bg-line" />
                </div>
                {openTasks.map((t) => (
                  <TaskItem key={t.id} task={t} openSignal={focusTask?.id === t.id ? focusTask.n : 0} />
                ))}
                {tasks.data && !openTasks.length && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-warning/12 px-4 py-2 text-xs text-warning-text">
                    Ochiq vazifa yo'q — keyingi qadamni rejalashtiring
                    {onAddTask && (
                      <button type="button" className="font-medium underline underline-offset-2 hover:no-underline" onClick={onAddTask}>
                        Vazifa qo'yish
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
