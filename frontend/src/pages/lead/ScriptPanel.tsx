import { useConfigList } from '../../api/config'
import type { Script } from '../../api/types'
import { Empty, ErrorBox, Skeleton } from '../../components/ui'

/** Suhbat skriptlari: joriy etapniki va umumiylari (backend `for_stage` bilan ikkalasini qaytaradi). */
export function ScriptPanel({ stageId }: { stageId: number }) {
  const q = useConfigList<Script>('/config/scripts/', { for_stage: stageId })
  if (q.isPending) return <Skeleton lines={6} />
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />
  const items = [...q.data]
    .filter((s) => s.is_active !== false)
    .sort((a, b) => Number(a.stage == null) - Number(b.stage == null) || (a.order ?? 0) - (b.order ?? 0))
  if (!items.length) return <Empty hint="ROP skriptni Sozlamalar → Skriptlar bo'limida qo'shadi.">Bu etap uchun skript yo'q</Empty>
  return (
    <div className="space-y-4">
      {items.map((s) => (
        <details key={s.id} open={items.length === 1} className="rounded-lg border border-line bg-panel p-4 text-sm">
          <summary className="flex cursor-pointer items-center justify-between gap-2 font-semibold">
            <span>{s.title}</span>
            <span className="shrink-0 text-xs font-normal text-muted">{s.stage == null ? 'Umumiy' : 'Shu etap'}</span>
          </summary>
          <div className="mt-2 whitespace-pre-wrap break-words text-text">{s.body}</div>
        </details>
      ))}
    </div>
  )
}
