import { CheckSquare, History, MessageSquare, Paperclip, Pin } from 'lucide-react'
import { useLeadFeed } from '../../api/queries'
import type { FeedItem, LeadEvent, Note, Task } from '../../api/types'
import { Empty, ErrorBox, Spinner } from '../../components/ui'
import { dateTime } from '../../lib/format'

function show(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'object' && v && 'name' in v) return String((v as { name: unknown }).name)
  if (typeof v === 'object' && v && 'full_name' in v) return String((v as { full_name: unknown }).full_name)
  return String(v)
}

function EventRow({ e }: { e: LeadEvent }) {
  const d = e.data ?? {}
  const change = 'old' in d || 'new' in d ? `${show(d.old)} → ${show(d.new)}` : ''
  const extra = typeof d.field === 'string' ? `${d.field}: ` : ''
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
        {n.file_url && (
          <a href={n.file_url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-primary-text">
            <Paperclip size={12} /> {n.file_name ?? 'Fayl'}
          </a>
        )}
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
        <span className="font-medium text-text">{t.task_type?.name ?? 'Vazifa'}</span>
        <span className="text-muted"> · muddat {dateTime(t.due_at)}</span>
        {t.text && <div className="text-muted">{t.text}</div>}
        {done && t.result && <div className="text-xs text-success-text">Natija: {t.result}</div>}
        <div className="text-xs text-muted">
          {t.created_by?.full_name ?? '—'} → {t.responsible?.full_name ?? '—'} · {dateTime(t.created_at)}
        </div>
      </div>
    </div>
  )
}

function Item({ item }: { item: FeedItem }) {
  if (item.type === 'note') return <NoteRow n={item.data as unknown as Note} />
  if (item.type === 'task') return <TaskRow t={item.data as unknown as Task} />
  return <EventRow e={item.data as unknown as LeadEvent} />
}

export function Feed({ leadId }: { leadId: number }) {
  const q = useLeadFeed(leadId)
  if (q.isPending) return <Spinner className="mx-auto my-6" />
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />
  const pinned = q.data.pages[0]?.pinned ?? []
  const items = q.data.pages.flatMap((p) => p.items)

  return (
    <div className="space-y-4">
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
        {items.map((it) => (
          <Item key={`${it.type}-${(it.data as { id?: number }).id}-${it.at}`} item={it} />
        ))}
      </div>
      {!items.length && <Empty hint="Yuqoridagi maydonda birinchi izohni yozing yoki vazifa qo'ying.">Hali hech narsa yo'q</Empty>}
      {q.hasNextPage && (
        <button className="btn-ghost w-full text-xs" onClick={() => q.fetchNextPage()} disabled={q.isFetchingNextPage}>
          {q.isFetchingNextPage ? 'Yuklanmoqda…' : 'Oldingilarini ko‘rsatish'}
        </button>
      )}
    </div>
  )
}
