import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useBuildings, useChessboard, useProjects } from '../api/queries'
import type { ChessUnit } from '../api/types'
import { Empty, ErrorBox, PageHeader, PageLoader , Skeleton } from '../components/ui'
import { ChessGrid } from '../components/ChessGrid'
import { UNIT_STATUS } from '../lib/realty'
import { useAuth } from '../auth/AuthContext'
import { ApartmentCard } from './realty/ApartmentCard'
import { ImportDialog } from './realty/ImportDialog'
import { FileSpreadsheet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

export function RealtyPage() {
  const [sp, setSp] = useSearchParams()
  const projects = useProjects()
  const projectId = Number(sp.get('project')) || projects.data?.[0]?.id
  const buildings = useBuildings(projectId)
  const buildingId = Number(sp.get('building')) || buildings.data?.[0]?.id
  const [filters, setFilters] = useState<Record<string, string>>({})
  const board = useChessboard(buildingId, filters)
  const [unit, setUnit] = useState<ChessUnit | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const { hasRole } = useAuth()

  // Loyiha almashganda blok tanlovi tozalanadi
  useEffect(() => {
    if (buildings.data && sp.get('building') && !buildings.data.some((b) => b.id === Number(sp.get('building')))) {
      const next = new URLSearchParams(sp)
      next.delete('building')
      setSp(next, { replace: true })
    }
  }, [buildings.data, sp, setSp])

  function select(key: 'project' | 'building', value: string) {
    const next = new URLSearchParams(sp)
    next.set(key, value)
    if (key === 'project') next.delete('building')
    setSp(next, { replace: true })
  }

  if (projects.isPending) return <PageLoader />
  if (projects.isError) return <div className="p-6"><ErrorBox error={projects.error} onRetry={() => projects.refetch()} /></div>
  if (!projects.data.length) return <div className="p-6"><Empty hint="ROP «Excel import» orqali loyiha va kvartiralarni yuklaydi.">Loyihalar hali qo'shilmagan</Empty></div>

  const counts = board.data?.counts
  const floors = board.data?.floors ?? []

  return (
    <div className="page-container">
      <PageHeader title="Shaxmatka">
        {hasRole('rop') && (
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <FileSpreadsheet size={16} /> Excel import
          </Button>
        )}
      </PageHeader>
      <div className="mb-4 flex flex-wrap gap-2">
        <NativeSelect className="w-auto" value={projectId ?? ''} onChange={(e) => select('project', e.target.value)} aria-label="Loyiha">
          {projects.data.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </NativeSelect>
        <div className="flex flex-wrap gap-1">
          {buildings.data?.map((b) => (
            <Button
              key={b.id}
              onClick={() => select('building', String(b.id))}
              variant={b.id === buildingId ? 'selected' : 'outline'}
            >
              {b.name}
            </Button>
          ))}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-2">
        <div>
          <Label className="mb-1.5" htmlFor="ch-rooms">Xonalar</Label>
          <NativeSelect id="ch-rooms" className="w-28" value={filters.rooms ?? ''} onChange={(e) => setFilters({ ...filters, rooms: e.target.value })}>
            <option value="">Hammasi</option>
            {[1, 2, 3, 4, 5].map((r) => (
              <option key={r} value={r}>{r} xona</option>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label className="mb-1.5" htmlFor="ch-status">Holat</Label>
          <NativeSelect id="ch-status" className="w-36" value={filters.status ?? ''} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            <option value="">Hammasi</option>
            {Object.entries(UNIT_STATUS).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </NativeSelect>
        </div>
        <div>
          <Label className="mb-1.5" htmlFor="ch-pmax">Narx (gacha)</Label>
          <Input id="ch-pmax" className="w-32" inputMode="numeric" value={filters.price_max ?? ''} onChange={(e) => setFilters({ ...filters, price_max: e.target.value })} />
        </div>
        {Object.values(filters).some(Boolean) && (
          <Button variant="ghost" onClick={() => setFilters({})}>Tozalash</Button>
        )}
      </div>

      {counts && (
        <div className="mb-4 flex flex-wrap gap-4 text-sm">
          {Object.entries(UNIT_STATUS).map(([k, v]) => (
            <span key={k} className="inline-flex items-center gap-2">
              <span className={`h-3 w-3 rounded ${v.dot}`} />
              {v.label}: <b>{counts[k as keyof typeof counts]}</b>
            </span>
          ))}
          <span className="text-muted">Jami: {counts.total}</span>
        </div>
      )}

      {board.isPending && buildingId ? (
        <Skeleton lines={6} />
      ) : board.isError ? (
        <ErrorBox error={board.error} onRetry={() => board.refetch()} />
      ) : !floors.length ? (
        <Empty>Bu blokda kvartiralar yo'q</Empty>
      ) : (
        <Card className="p-4">
          <ChessGrid floors={board.data?.floors ?? []} onPick={setUnit} />
        </Card>
      )}

      {unit && <ApartmentCard unit={unit} onClose={() => setUnit(null)} />}
      {importOpen && <ImportDialog onClose={() => setImportOpen(false)} />}
    </div>
  )
}
