import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'

export interface Column<T> {
  key: string
  header: ReactNode
  cell: (row: T) => ReactNode
  /** API qo'llaydigan saralash maydoni (`ordering`). Berilmasa ustun saralanmaydi. */
  sortKey?: string
  align?: 'right'
  /** Shu kenglikdan kichikda ustun yashiriladi (mobil kartada baribir ko'rinadi). */
  showFrom?: 'xl' | '2xl'
  className?: string
}

const SHOW_FROM = { xl: 'max-xl:hidden', '2xl': 'max-2xl:hidden' }

/**
 * Jadval: sticky sarlavha, ustun bo'yicha saralash (`?ordering=`), tanlash, qator ustida tezkor amallar.
 * 1024px dan kichikda jadval o'rniga karta-ro'yxat (`mobileRow`) — gorizontal scroll yo'q.
 * Sticky ishlashi uchun ota konteyner aylanuvchi (overflow-auto) bo'lsin, o'rovchi esa `overflow-clip`.
 */
export function DataTable<T>({
  rows,
  columns,
  getId,
  label,
  onRowClick,
  mobileRow,
  rowActions,
  ordering,
  onOrdering,
  selection,
  rowLabel,
  empty,
  busy,
}: {
  rows: T[]
  columns: Column<T>[]
  getId: (row: T) => number
  label: string
  onRowClick?: (row: T) => void
  mobileRow: (row: T) => ReactNode
  rowActions?: (row: T) => ReactNode
  ordering?: string
  onOrdering?: (v: string | undefined) => void
  selection?: { ids: Set<number>; toggle: (ids: number[], on: boolean) => void }
  /** Tanlash checkbox'i uchun qator nomi. */
  rowLabel?: (row: T) => string
  empty?: ReactNode
  busy?: boolean
}) {
  const pageIds = rows.map(getId)
  const allOn = !!selection && pageIds.length > 0 && pageIds.every((id) => selection.ids.has(id))
  const someOn = !!selection && pageIds.some((id) => selection.ids.has(id))

  // Bosish tartibi: kamayish → o'sish → saralashsiz.
  function nextOrdering(key: string) {
    if (ordering === `-${key}`) return key
    if (ordering === key) return undefined
    return `-${key}`
  }

  return (
    <div className={cn('transition-opacity duration-150', busy && 'opacity-60')} aria-busy={busy || undefined}>
      {/* Keng ekran: jadval */}
      <table className="w-full text-sm max-lg:hidden" aria-label={label}>
        <thead className="sticky top-0 z-10 bg-panel text-left text-xs text-muted shadow-[inset_0_-1px_0_var(--line)]">
          <tr>
            {selection && (
              <th className="w-10 rounded-tl-xl pl-4">
                <Checkbox
                  checked={allOn ? true : someOn ? 'indeterminate' : false}
                  onCheckedChange={(v) => selection.toggle(pageIds, v === true)}
                  aria-label="Sahifadagi hammasini tanlash"
                />
              </th>
            )}
            {columns.map((c, i) => {
              const dir = ordering === c.sortKey ? 'ascending' : ordering === `-${c.sortKey}` ? 'descending' : undefined
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={c.sortKey ? (dir ?? 'none') : undefined}
                  className={cn(
                    'h-10 px-4 font-medium whitespace-nowrap',
                    c.align === 'right' && 'text-right',
                    c.showFrom && SHOW_FROM[c.showFrom],
                    !selection && i === 0 && 'rounded-tl-xl',
                  )}
                >
                  {c.sortKey && onOrdering ? (
                    <button
                      type="button"
                      className={cn(
                        '-mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-text focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none',
                        dir && 'text-text',
                      )}
                      onClick={() => onOrdering(nextOrdering(c.sortKey!))}
                    >
                      {c.header}
                      {dir === 'ascending' ? <ArrowUp size={12} /> : dir === 'descending' ? <ArrowDown size={12} /> : <ChevronsUpDown size={12} className="opacity-50" />}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              )
            })}
            {rowActions && <th className="w-px rounded-tr-xl"><span className="sr-only">Amallar</span></th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-line-soft">
          {rows.map((r) => {
            const id = getId(r)
            const on = selection?.ids.has(id)
            return (
              <tr
                key={id}
                className={cn('group h-12 transition-colors duration-100 hover:bg-panel-2/60', onRowClick && 'cursor-pointer', on && 'bg-accent-subtle/70 hover:bg-accent-subtle')}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
              >
                {selection && (
                  <td className="w-10 pl-4" onClick={(e) => e.stopPropagation()}>
                    <Checkbox checked={!!on} onCheckedChange={(v) => selection.toggle([id], v === true)} aria-label={`${rowLabel?.(r) ?? `#${id}`} — tanlash`} />
                  </td>
                )}
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={cn('px-4 py-1.5', c.align === 'right' && 'text-right tabular-nums', c.showFrom && SHOW_FROM[c.showFrom], c.className)}
                  >
                    {c.cell(r)}
                  </td>
                ))}
                {rowActions && (
                  <td className="w-px pr-2" onClick={(e) => e.stopPropagation()}>
                    {/* Sichqoncha ustida yoki klaviatura fokusida ko'rinadi */}
                    <div className="flex items-center justify-end gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 has-[[data-state=open]]:opacity-100">
                      {rowActions(r)}
                    </div>
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>

      {/* Telefon va planshet: karta-ro'yxat */}
      <ul className="divide-y divide-line-soft lg:hidden" aria-label={label}>
        {rows.map((r) => (
          <li key={getId(r)}>{mobileRow(r)}</li>
        ))}
      </ul>

      {!rows.length && empty}
    </div>
  )
}
