import { useState } from 'react'
import { useBuildings, useChessboard, useProjects } from '../api/queries'
import type { ChessUnit } from '../api/types'
import { money } from '../lib/format'
import { UNIT_STATUS } from '../lib/realty'
import { ChessGrid } from './ChessGrid'
import { Skeleton } from './ui'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'

/** Kvartirani shaxmatkadan tanlash (bron / sotuv / shartnoma oynalari ichida). */
export function ApartmentPicker({
  value,
  onChange,
  allow = ['available'],
}: {
  value: ChessUnit | null
  onChange: (u: ChessUnit) => void
  allow?: string[]
}) {
  const projects = useProjects()
  const [project, setProject] = useState<number | undefined>()
  const projectId = project ?? projects.data?.[0]?.id
  const buildings = useBuildings(projectId)
  const [building, setBuilding] = useState<number | undefined>()
  const buildingId = building && buildings.data?.some((b) => b.id === building) ? building : buildings.data?.[0]?.id
  const board = useChessboard(buildingId, {})

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {(projects.data?.length ?? 0) > 1 && (
          <NativeSelect className="w-auto py-2" value={projectId ?? ''} onChange={(e) => setProject(Number(e.target.value))} aria-label="Loyiha">
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </NativeSelect>
        )}
        {buildings.data?.map((b) => (
          <Button
            type="button"
            key={b.id}
            onClick={() => setBuilding(b.id)}
            variant={b.id === buildingId ? 'selected' : 'outline'} className="px-2 py-1"
          >
            {b.name} <span className="text-xs opacity-75">{b.counts.available} bo'sh</span>
          </Button>
        ))}
      </div>
      <div className="max-h-72 overflow-auto rounded-lg border border-line p-1">
        {board.isPending ? (
          <Skeleton lines={5} />
        ) : (
          <ChessGrid compact floors={board.data?.floors ?? []} onPick={onChange} selectable={(u) => allow.includes(u.status)} selectedId={value?.id} />
        )}
      </div>
      {value && (
        <div className="rounded-lg bg-accent-subtle/60 px-4 py-2 text-sm">
          <b>№{value.number}</b> · {value.rooms} xona · {value.area} m² · {money(value.total_price, value.currency)}{' '}
          <span className="text-xs text-muted">({UNIT_STATUS[value.status]?.label})</span>
        </div>
      )}
    </div>
  )
}
