import { useInfiniteQuery } from '@tanstack/react-query'
import { CheckCheck } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { api } from '../api/client'
import { useTaskCounts, type TaskBucket } from '../api/queries'
import type { Paginated, Task } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { TaskItem } from '../components/TaskItem'
import { ErrorBox, PageHeader, Spinner } from '../components/ui'

type ColKey = 'overdue' | 'today' | 'next'

// TZ: muddati o'tgan — qizil, bugun — yashil, keyingi — kulrang.
const COLS: { key: ColKey; label: string; bar: string; dot: string; buckets: { b: TaskBucket; title?: string }[] }[] = [
  { key: 'overdue', label: "Muddati o'tgan", bar: 'border-t-danger', dot: 'bg-danger', buckets: [{ b: 'overdue' }] },
  { key: 'today', label: 'Bugun', bar: 'border-t-success', dot: 'bg-success', buckets: [{ b: 'today' }] },
  { key: 'next', label: 'Keyingi', bar: 'border-t-neutral', dot: 'bg-neutral', buckets: [{ b: 'tomorrow', title: 'Ertaga' }, { b: 'later', title: 'Keyinroq' }] },
]

function useBucket(bucket: TaskBucket, all: boolean) {
  return useInfiniteQuery({
    queryKey: ['tasks', bucket, 'infinite', all],
    queryFn: ({ pageParam }) =>
      api<Paginated<Task>>('/tasks/', { query: { bucket, page: pageParam, responsible: all ? 'all' : undefined } }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
  })
}

function BucketList({ bucket, title, all }: { bucket: TaskBucket; title?: string; all: boolean }) {
  const q = useBucket(bucket, all)
  const items = q.data?.pages.flatMap((p) => p.results) ?? []
  return (
    <div className="space-y-2">
      {title && items.length > 0 && <div className="pt-2 text-xs font-medium text-muted">{title}</div>}
      {q.isPending && <div className="flex justify-center p-4"><Spinner /></div>}
      {q.isError && <ErrorBox error={q.error} onRetry={() => q.refetch()} />}
      {items.map((t) => (
        <TaskItem key={t.id} task={t} showLead />
      ))}
      {q.hasNextPage && (
        <button className="btn-ghost w-full" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
          {q.isFetchingNextPage ? 'Yuklanmoqda…' : "Ko'proq ko'rsatish"}
        </button>
      )}
    </div>
  )
}

export function TasksPage() {
  const [sp, setSp] = useSearchParams()
  const { hasRole } = useAuth()
  const isRop = hasRole('rop')
  const all = isRop && sp.get('all') === '1'
  const showDone = sp.get('done') === '1'
  const mobileCol = (COLS.find((c) => c.key === sp.get('col'))?.key ?? 'today') as ColKey
  const counts = useTaskCounts()

  function set(patch: Record<string, string | undefined>) {
    const next = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setSp(next, { replace: true })
  }

  // Hisoblagich faqat shaxsiy vazifalar uchun (BACKEND_TODO 4).
  const countOf = (c: ColKey) => {
    if (!counts.data || all) return null
    return c === 'next' ? counts.data.tomorrow + counts.data.later : counts.data[c]
  }

  return (
    <div className="flex h-full flex-col p-4 md:p-6">
      <PageHeader title="Vazifalar">
        {isRop && (
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={all} onChange={(e) => set({ all: e.target.checked ? '1' : undefined })} />
            Barcha xodimlar
          </label>
        )}
        <button className={showDone ? 'btn-primary' : 'btn-outline'} onClick={() => set({ done: showDone ? undefined : '1' })} aria-pressed={showDone}>
          <CheckCheck size={16} /> Bajarilganlar
        </button>
      </PageHeader>

      {counts.data && !all && counts.data.leads_without_task > 0 && (
        <Link to="/leads?view=list&task_status=none" className="mb-4 block rounded-lg border border-warning/40 bg-warning/15 px-4 py-2 text-sm text-warning-text">
          {counts.data.leads_without_task} ta lidda vazifa yo'q — ko'rish
        </Link>
      )}

      {showDone ? (
        <div className="card p-4">
          <h2 className="mb-2 text-sm font-semibold">Bajarilgan vazifalar</h2>
          <BucketList bucket="done" all={all} />
        </div>
      ) : (
        <>
          {/* Telefon: 3 tab (rangli nuqta + son) */}
          <div className="mb-4 flex rounded-lg border border-line bg-panel p-1 lg:hidden" role="tablist">
            {COLS.map((c) => (
              <button
                key={c.key}
                role="tab"
                aria-selected={mobileCol === c.key}
                onClick={() => set({ col: c.key })}
                className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-lg text-sm ${mobileCol === c.key ? 'bg-panel-2 font-semibold text-text' : 'text-muted'}`}
              >
                <span className={`h-2 w-2 rounded-full ${c.dot}`} aria-hidden />
                {c.label}
                {countOf(c.key) != null && <span className="text-xs tabular-nums text-muted">{countOf(c.key)}</span>}
              </button>
            ))}
          </div>
          {/* Keng ekran: uch ustun yonma-yon */}
          <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-3">
            {COLS.map((c) => (
              <section
                key={c.key}
                aria-label={c.label}
                className={`${mobileCol === c.key ? 'flex' : 'hidden'} min-h-0 flex-col rounded-lg border border-line border-t-4 bg-panel lg:flex ${c.bar}`}
              >
                <div className="flex items-center justify-between px-4 py-2">
                  <h2 className="text-sm font-semibold">{c.label}</h2>
                  {countOf(c.key) != null && (
                    <span className={`rounded-full px-2 text-xs font-semibold tabular-nums ${c.key === 'overdue' && countOf(c.key) ? 'bg-danger-solid text-white' : 'bg-panel-2 text-muted'}`}>
                      {countOf(c.key)}
                    </span>
                  )}
                </div>
                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-2 pb-2">
                  {c.buckets.map(({ b, title }) => (
                    <BucketList key={b} bucket={b} title={title} all={all} />
                  ))}
                  {countOf(c.key) === 0 && <div className="p-4 text-center text-sm text-muted">Vazifa yo'q</div>}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
