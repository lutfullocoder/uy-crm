import type { ReactNode } from 'react'
import { SegmentedControl } from '@/components/ui/segmented'
import { Link } from 'react-router'
import { Empty } from '../../components/ui'
import { money } from '../../lib/format'
import { Card } from '@/components/ui/card'

/** {valyuta: summa} — har valyuta alohida qatorda (so'm va dollar qo'shilmaydi). Bo'sh bo'lsa "—". */
export function Money({ value }: { value: Record<string, string> | null | undefined }) {
  const parts = Object.entries(value ?? {})
  if (!parts.length) return <>—</>
  return (
    <>
      {parts.map(([c, v]) => (
        <div key={c} className="whitespace-nowrap">{money(v, c)}</div>
      ))}
    </>
  )
}

/** Lidlar soni — bosilsa shu filtr bilan lidlar ro'yxati (TZ: raqam bosilsa ro'yxat, 2 bosish). */
export function LeadsLink({ to, children, label }: { to?: string; children: ReactNode; label?: string }) {
  if (!to) return <>{children}</>
  return (
    <Link to={to} className="text-primary-text hover:underline" aria-label={label}>
      {children}
    </Link>
  )
}

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <Card asChild><section className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
        <h2 className="text-sm font-semibold">{title}</h2>
        {aside}
      </div>
      <div className="p-4 pt-2">{children}</div>
    </section></Card>
  )
}

/** Ko'rsatkich plitkasi: bitta son — `text-kpi` (Ish stoli bilan bir xil), pul — `text-lg`. `to` — lidlar ro'yxati. */
export function Stat({ label, value, hint, tone, to }: { label: string; value: ReactNode; hint?: string; tone?: 'red'; to?: string }) {
  const size = typeof value === 'number' ? 'text-kpi leading-none' : 'text-lg leading-snug'
  const body = (
    <>
      <div className="text-sm text-muted">{label}</div>
      <div className={`mt-2 font-semibold tracking-tight tabular-nums ${size} ${tone === 'red' ? 'text-danger-text' : ''}`}>{value}</div>
      {hint && <div className="mt-2 truncate text-xs text-muted" title={hint}>{hint}</div>}
    </>
  )
  return to ? (
    <Link to={to} className="block min-w-0 bg-panel px-5 py-4 transition-colors duration-150 hover:bg-panel-2/50 focus-visible:ring-[3px] focus-visible:ring-ring/35 focus-visible:outline-none">{body}</Link>
  ) : (
    <div className="min-w-0 bg-panel px-5 py-4">{body}</div>
  )
}

/** Ko'rsatkichlar qatori: bitta karta, kataklar ingichka chiziq bilan ajratilgan (Ish stoli bilan bir xil). */
export function StatGrid({ className = '', children }: { className?: string; children: ReactNode }) {
  return <Card className={`grid gap-px overflow-hidden bg-line ${className}`}>{children}</Card>
}

export interface Col<T> {
  label: string
  render: (row: T) => ReactNode
  num?: boolean
}

/** Hisobot jadvali: raqamli ustunlar o'ngga; birinchi ustun yopishqoq; keng bo'lsa klaviatura bilan suriladi. */
export function Table<T>({ cols, rows, rowKey, foot, label, empty = "Ma'lumot yo'q", hint, minWidth = 640 }: {
  cols: Col<T>[]
  rows: T[]
  rowKey: (row: T, i: number) => string | number
  foot?: T
  /** Ekran o'quvchi uchun jadval nomi (surish hududi) */
  label: string
  empty?: string
  hint?: ReactNode
  minWidth?: number
}) {
  if (!rows.length) return <Empty hint={hint}>{empty}</Empty>
  const cell = (c: Col<T>, i: number, bg: string) =>
    `px-4 py-2 ${c.num ? 'text-right' : ''} ${i === 0 ? `sticky left-0 z-10 whitespace-nowrap ${bg}` : ''}`
  return (
    <div
      className="-mx-4 overflow-x-auto shadow-[inset_-8px_0_8px_-8px_rgb(0_0_0/0.4)] focus-visible:outline-2 focus-visible:outline-primary"
      tabIndex={0}
      role="region"
      aria-label={label}
    >
      <table className="w-full text-sm tabular-nums" style={{ minWidth }}>
        <thead className="border-b border-line text-left text-xs text-muted">
          <tr>
            {cols.map((c, i) => (
              <th key={c.label} scope="col" className={`${cell(c, i, 'bg-panel')} h-9 whitespace-nowrap font-medium`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line-soft">
          {rows.map((r, ri) => (
            <tr key={rowKey(r, ri)}>
              {cols.map((c, i) => (
                <td key={c.label} className={cell(c, i, 'bg-panel')}>{c.render(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
        {foot && (
          <tfoot className="border-t border-line font-semibold">
            <tr>
              {cols.map((c, i) => (
                <td key={c.label} className={cell(c, i, 'bg-panel')}>{c.render(foot)}</td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

/** Gorizontal ustunchalar (Ish stoli `Bars` bilan bir xil): nom, son va ulush; `to` bo'lsa qator havola. */
export function CountBars({ rows, empty = "Ma'lumot yo'q" }: { rows: { label: string; count: number; to?: string }[]; empty?: string }) {
  const total = rows.reduce((s, r) => s + r.count, 0)
  const max = Math.max(1, ...rows.map((r) => r.count))
  if (!rows.length) return <Empty>{empty}</Empty>
  return (
    <div className="space-y-2">
      {rows.map((r) => {
        const inner = (
          <>
            <div className="mb-1 flex justify-between gap-2">
              <span className="truncate text-muted">{r.label}</span>
              <span className="shrink-0 font-medium tabular-nums">
                {r.count} <span className="text-xs font-normal text-muted">{total ? Math.round((r.count * 100) / total) : 0}%</span>
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-panel-2">
              <div className="h-1.5 rounded-full bg-primary/80" style={{ width: `${(r.count / max) * 100}%` }} />
            </div>
          </>
        )
        return r.to ? (
          <Link key={r.label} to={r.to} className="block text-sm hover:opacity-80">{inner}</Link>
        ) : (
          <div key={r.label} className="text-sm">{inner}</div>
        )
      })}
    </div>
  )
}

/** Segment almashtirgich — umumiy SegmentedControl ustida. */
export function Toggle<V extends string>({ value, options, onChange, label }: {
  value: V
  options: [V, string][]
  onChange: (v: V) => void
  label: string
}) {
  return (
    <SegmentedControl label={label} value={value} onChange={onChange} items={options.map(([k, text]) => ({ value: k, label: text }))} />
  )
}

/** Filtr almashganda eski ma'lumot ko'rinib turadi, lekin xira — yangilanayotgani bilinsin. */
export function Busy({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <div aria-busy={busy} className={`space-y-4 transition-opacity ${busy ? 'opacity-60' : ''}`}>
      {children}
    </div>
  )
}

/** Birinchi yuklanish: plitkalar va jadval shaklidagi skeleton (300ms dan keyin ko'rinadi). */
export function TabSkeleton() {
  const block = 'animate-pulse rounded-lg border border-line bg-panel motion-reduce:animate-none'
  return (
    <div className="skeleton-delay space-y-4" role="status" aria-label="Yuklanmoqda">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className={`h-28 ${block}`} />
        ))}
      </div>
      <div className={`h-64 ${block}`} />
    </div>
  )
}
