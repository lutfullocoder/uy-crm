import { useInfiniteQuery } from '@tanstack/react-query'
import { CheckCheck } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api } from '../api/client'
import { useTaskCounts, type TaskBucket } from '../api/queries'
import type { Paginated, Task } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { TaskItem } from '../components/TaskItem'
import { ErrorBox, PageHeader, Spinner } from '../components/ui'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'

type ColKey = 'overdue' | 'today' | 'next'

// TZ: muddati o'tgan — qizil, bugun — yashil, keyingi — kulrang.
const COLS: { key: ColKey; label: string; dot: string; buckets: { b: TaskBucket; title?: string }[] }[] = [
  { key: 'overdue', label: "Muddati o'tgan", dot: 'bg-danger', buckets: [{ b: 'overdue' }] },
  { key: 'today', label: 'Bugun', dot: 'bg-success', buckets: [{ b: 'today' }] },
  { key: 'next', label: 'Keyingi', dot: 'bg-neutral', buckets: [{ b: 'tomorrow', title: 'Ertaga' }, { b: 'later', title: 'Keyinroq' }] },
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
        <Button variant="ghost" className="w-full" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
          {q.isFetchingNextPage ? 'Yuklanmoqda…' : "Ko'proq ko'rsatish"}
        </Button>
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
  const counts = useTaskCounts(all ? 'all' : undefined)

  function set(patch: Record<string, string | undefined>) {
    const next = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setSp(next, { replace: true })
  }

  const countOf = (c: ColKey) => {
    if (!counts.data) return null
    return c === 'next' ? counts.data.tomorrow + counts.data.later : counts.data[c]
  }

  return (
    <div className="page-container flex h-full flex-col">
      <PageHeader title="Vazifalar">
        {isRop && (
          <label className="flex h-8 cursor-pointer items-center gap-2 text-sm text-muted hover:text-text max-md:h-11">
            <Checkbox checked={all} onCheckedChange={(v) => set({ all: v === true ? '1' : undefined })} />
            Barcha xodimlar
          </label>
        )}
        <Button size="sm" variant={showDone ? 'secondary' : 'outline'} onClick={() => set({ done: showDone ? undefined : '1' })} aria-pressed={showDone}>
          <CheckCheck /> Bajarilganlar
        </Button>
      </PageHeader>

      {counts.data && counts.data.leads_without_task > 0 && (
        <Link to="/leads?view=list&task_status=none" className="mb-4 flex items-center gap-2 rounded-lg border border-warning/25 bg-warning/8 px-4 py-2.5 text-sm text-warning-text transition-colors hover:bg-warning/12">
          <span className="size-1.5 rounded-full bg-warning" aria-hidden />
          <span className="flex-1">{counts.data.leads_without_task} ta lidda vazifa yo'q</span>
          <span className="text-xs font-medium">Ko'rish →</span>
        </Link>
      )}

      {showDone ? (
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-semibold">Bajarilgan vazifalar</h2>
          <BucketList bucket="done" all={all} />
        </Card>
      ) : (
        <>
          {/* Telefon: 3 tab (rangli nuqta + son) */}
          <Tabs value={mobileCol} onValueChange={(v) => set({ col: v })} className="mb-4 lg:hidden">
            <TabsList className="h-11 w-full">
              {COLS.map((c) => (
                <TabsTrigger key={c.key} value={c.key} className="min-w-0 px-1.5">
                  <span className={`size-2 shrink-0 rounded-full ${c.dot}`} aria-hidden />
                  <span className="truncate">{c.label}</span>
                  {countOf(c.key) != null && <span className="text-xs tabular-nums text-muted">{countOf(c.key)}</span>}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {/* Keng ekran: uch ustun yonma-yon */}
          <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-3">
            {COLS.map((c) => (
              <section
                key={c.key}
                aria-label={c.label}
                className={cn(mobileCol === c.key ? 'flex' : 'hidden', 'min-h-0 flex-col rounded-xl bg-panel-2/50 lg:flex dark:bg-panel/50')}
              >
                <div className="flex items-center justify-between px-4 pt-3 pb-2 max-lg:hidden">
                  <h2 className="flex items-center gap-2 text-sm font-medium">
                    <span className={cn('size-2 rounded-full', c.dot)} aria-hidden />
                    {c.label}
                  </h2>
                  {countOf(c.key) != null && (
                    <span className={cn('rounded-md px-1.5 text-xs font-medium tabular-nums', c.key === 'overdue' && countOf(c.key) ? 'bg-danger/12 text-danger-text' : 'text-muted')}>
                      {countOf(c.key)}
                    </span>
                  )}
                </div>
                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-2 pb-2 max-lg:pt-2">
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
