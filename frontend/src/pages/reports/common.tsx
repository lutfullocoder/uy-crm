import type { ReactNode } from 'react'
import { Empty } from '../../components/ui'
import { money } from '../../lib/format'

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

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
        <h3 className="text-sm font-semibold">{title}</h3>
        {aside}
      </div>
      <div className="p-4 pt-2">{children}</div>
    </section>
  )
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'red' }) {
  return (
    <div className="card p-4">
      <div className="text-sm text-muted">{label}</div>
      <div className={`mt-2 text-lg font-semibold leading-snug tabular-nums ${tone === 'red' ? 'text-danger-text' : ''}`}>{value}</div>
      {hint && <div className="mt-1 truncate text-xs text-muted">{hint}</div>}
    </div>
  )
}

export interface Col<T> {
  label: string
  render: (row: T) => ReactNode
  num?: boolean
}

/** Hisobot jadvali: raqamli ustunlar o'ngga tekislanadi; `foot` — jami qatori. */
export function Table<T>({ cols, rows, rowKey, foot, empty = "Ma'lumot yo'q", minWidth = 640 }: {
  cols: Col<T>[]
  rows: T[]
  rowKey: (row: T, i: number) => string | number
  foot?: T
  empty?: string
  minWidth?: number
}) {
  if (!rows.length) return <Empty>{empty}</Empty>
  const cell = (c: Col<T>) => `px-4 py-2 ${c.num ? 'text-right' : ''}`
  return (
    <div className="-mx-4 overflow-x-auto">
      <table className="w-full text-sm tabular-nums" style={{ minWidth }}>
        <thead className="bg-panel-2 text-left text-xs text-muted">
          <tr>
            {cols.map((c) => (
              <th key={c.label} scope="col" className={`${cell(c)} font-medium`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => (
            <tr key={rowKey(r, i)}>
              {cols.map((c) => (
                <td key={c.label} className={cell(c)}>{c.render(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
        {foot && (
          <tfoot className="border-t border-line font-semibold">
            <tr>
              {cols.map((c) => (
                <td key={c.label} className={cell(c)}>{c.render(foot)}</td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

/** Gorizontal ustunchalar: nom, son va ulush. */
export function CountBars({ rows, empty = "Ma'lumot yo'q" }: { rows: { label: string; count: number }[]; empty?: string }) {
  const total = rows.reduce((s, r) => s + r.count, 0)
  const max = Math.max(1, ...rows.map((r) => r.count))
  if (!rows.length) return <Empty>{empty}</Empty>
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.label} className="text-sm">
          <div className="mb-1 flex justify-between gap-2">
            <span className="truncate text-muted">{r.label}</span>
            <span className="shrink-0 font-medium tabular-nums">
              {r.count} <span className="text-xs font-normal text-muted">{total ? Math.round((r.count * 100) / total) : 0}%</span>
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-panel-2">
            <div className="h-1.5 rounded-full bg-primary" style={{ width: `${(r.count / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Ikki-uch variantli almashtirgich (masalan: manba / kampaniya). */
export function Toggle<V extends string>({ value, options, onChange, label }: {
  value: V
  options: [V, string][]
  onChange: (v: V) => void
  label: string
}) {
  return (
    <div className="flex w-fit rounded-lg border border-line bg-panel p-1" role="group" aria-label={label}>
      {options.map(([k, text]) => (
        <button
          key={k}
          aria-pressed={value === k}
          className={`h-8 rounded-lg px-4 text-sm ${value === k ? 'bg-primary font-semibold text-white' : 'text-muted hover:text-text'}`}
          onClick={() => onChange(k)}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
