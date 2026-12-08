import type { ChessFloor } from '../lib/chess'
import { UNIT_STATUS } from '../lib/realty'
import type { ChessUnit } from '../api/types'

interface Props {
  floors: ChessFloor[]
  onPick: (u: ChessUnit) => void
  /** Tanlab bo'lmaydigan kataklar xira va bosilmaydi (masalan, bron oynasida faqat bo'shlari). */
  selectable?: (u: ChessUnit) => boolean
  selectedId?: number
  compact?: boolean
}

export function ChessGrid({ floors, onPick, selectable, selectedId, compact = false }: Props) {
  const sorted = [...floors].sort((a, b) => b.floor - a.floor)
  const columns = Math.max(1, ...sorted.map((f) => f.units.length))
  return (
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-1">
        <tbody>
          {sorted.map((f) => (
            <tr key={f.floor}>
              <th className="sticky left-0 z-10 w-8 bg-panel pr-1 text-right text-xs font-medium text-muted">{f.floor}</th>
              {f.units.map((u, i) => {
                const can = selectable ? selectable(u) : true
                return (
                  <td key={u.id} className={i > 0 && f.units[i - 1].entrance !== u.entrance ? 'pl-4' : ''}>
                    <button
                      type="button"
                      onClick={() => can && onPick(u)}
                      disabled={!can}
                      className={`flex flex-col items-center justify-center whitespace-nowrap rounded-lg text-xs leading-tight transition ${
                        compact ? 'h-11 w-14' : 'h-14 w-20'
                      } ${UNIT_STATUS[u.status]?.cls ?? 'bg-line'} ${u.matches && can ? '' : 'opacity-25'} ${
                        selectedId === u.id ? 'ring-4 ring-primary ring-offset-2 ring-offset-bg' : ''
                      } disabled:cursor-not-allowed`}
                      title={`№${u.number}, ${u.rooms} xona, ${u.area} m²`}
                      aria-label={`№${u.number}, ${u.rooms} xona, ${Number(u.area)} m², ${UNIT_STATUS[u.status]?.label.toLowerCase() ?? u.status}`}
                    >
                      <span className="font-semibold">{u.number}</span>
                      <span className="opacity-90">
                        {u.rooms}x{compact ? '' : ` · ${Number(u.area)}m²`}
                      </span>
                    </button>
                  </td>
                )
              })}
              {Array.from({ length: columns - f.units.length }).map((_, i) => (
                <td key={`e${i}`} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
