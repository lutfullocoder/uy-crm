import { Columns3, List, Plus, Search, SlidersHorizontal, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLeadSummary, usePipelines } from '../api/queries'
import { money } from '../lib/format'
import { ErrorBox, PageLoader } from '../components/ui'
import { FiltersPanel } from './leads/FiltersPanel'
import { Kanban } from './leads/Kanban'
import { useAuth } from '../auth/AuthContext'
import { BulkBar } from './leads/BulkBar'
import { LeadImportDialog } from './leads/LeadImportDialog'
import { LeadList } from './leads/LeadList'
import { NewLeadDialog } from './leads/NewLeadDialog'
import { useLeadFilters } from './leads/useLeadFilters'

export function LeadsPage() {
  const { filters, view, page, update, activeCount } = useLeadFilters()
  const pipelines = usePipelines()
  const [showFilters, setShowFilters] = useState(activeCount > 0)
  const [creating, setCreating] = useState(false)
  const [importing, setImporting] = useState(false)
  const { hasRole } = useAuth()
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const toggle = (ids: number[], on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
      return next
    })
  const [search, setSearch] = useState(filters.q ?? '')
  const firstPipeline = pipelines.data?.find((p) => p.is_active) ?? pipelines.data?.[0]
  const summary = useLeadSummary(firstPipeline?.id, { ...filters, stage: undefined })

  // Qidiruv: yozish to'xtagach 300ms
  useEffect(() => {
    const t = setTimeout(() => {
      if ((filters.q ?? '') !== search) update({ q: search || undefined })
    }, 300)
    return () => clearTimeout(t)
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- faqat matn o'zgarganda ishlaydi
  }, [search])

  if (pipelines.isPending) return <PageLoader variant="columns" />
  if (pipelines.isError) return <div className="p-6"><ErrorBox error={pipelines.error} onRetry={() => pipelines.refetch()} /></div>

  // Bitta voronka ishlatiladi — birinchi faolini olamiz.
  const pipeline = pipelines.data.find((p) => p.is_active) ?? pipelines.data[0]
  const stages = (pipeline?.stages ?? []).filter((s) => s.is_active).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const kanbanFilters = { ...filters, stage: undefined }
  // Jami son va summa (etaplar yig'indisi; ro'yxatda etap filtri ham hisobga olinadi).
  const sumRows = (summary.data ?? []).filter((r) => view === 'kanban' || !filters.stage?.length || filters.stage.includes(r.stage))
  const total = sumRows.reduce((a, r) => a + r.count, 0)
  const usd = sumRows.reduce((a, r) => a + Number(r.amount_usd), 0)
  const uzs = sumRows.reduce((a, r) => a + Number(r.amount_uzs), 0)
  const amountText = [usd ? money(usd, 'USD') : '', uzs ? money(uzs, 'UZS') : ''].filter(Boolean).join(' + ') || money(0, 'USD')

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 px-4 pb-4 pt-4 md:px-6 md:pt-6">
        <h1 className="mr-2 text-lg font-semibold">{pipeline?.name || 'Lidlar'}</h1>
        <div className="flex rounded-lg border border-line bg-panel p-1" role="tablist" aria-label="Ko'rinish">
          <button
            className={`btn h-8 px-2 ${view === 'kanban' ? 'bg-primary/15 text-primary-text' : 'text-muted'}`}
            onClick={() => update({ view: undefined })}
            role="tab"
            aria-selected={view === 'kanban'}
            aria-label="Kanban"
          >
            <Columns3 size={16} /> <span className="hidden sm:inline">Kanban</span>
          </button>
          <button
            className={`btn h-8 px-2 ${view === 'list' ? 'bg-primary/15 text-primary-text' : 'text-muted'}`}
            onClick={() => update({ view: 'list' })}
            role="tab"
            aria-selected={view === 'list'}
            aria-label="Ro'yxat"
          >
            <List size={16} /> <span className="hidden sm:inline">Ro'yxat</span>
          </button>
        </div>
        <div className="relative order-last w-full sm:order-none sm:w-64">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input pl-10" placeholder="Ism yoki telefon" aria-label="Lid qidirish" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <button
          className={`${showFilters ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
          aria-label={activeCount ? `Filtr, ${activeCount} ta faol` : 'Filtr'}
        >
          <SlidersHorizontal size={16} />
          <span className="hidden sm:inline">Filtr</span>
          {activeCount > 0 && <span className="rounded-full bg-danger-solid px-2 text-xs font-semibold text-white">{activeCount}</span>}
        </button>
        <span className="ml-auto text-sm text-muted tabular-nums" aria-live="polite">
          {total} ta lid · {amountText}
        </span>
        {hasRole('rop') && (
          <button className="btn-outline" onClick={() => setImporting(true)} aria-label="Excel'dan import" title="Eski lidlar bazasini Excel'dan yuklash">
            <Upload size={16} /> <span className="hidden lg:inline">Import</span>
          </button>
        )}
        <button className="btn-primary" onClick={() => setCreating(true)} aria-label="Yangi lid qo'shish">
          <Plus size={16} /> <span className="hidden sm:inline">Qo'shish</span>
        </button>
      </div>
      {showFilters && (
        <div className="px-4 md:px-6">
          <FiltersPanel filters={filters} stages={stages} showStage={view === 'list'} pipeline={pipeline?.id} update={update} />
        </div>
      )}
      <div className="min-h-0 flex-1">
        {view === 'kanban' ? (
          pipeline ? (
            <Kanban stages={stages} pipeline={pipeline.id} filters={kanbanFilters} />
          ) : (
            <div className="p-6 text-sm text-muted">Voronka sozlanmagan.</div>
          )
        ) : (
          <div className="px-4 pb-6 md:px-6">
            {selected.size > 0 && <BulkBar ids={[...selected]} stages={stages} onClear={() => setSelected(new Set())} />}
            <LeadList filters={filters} page={page} setPage={(p) => update({ page: p })} selection={{ ids: selected, toggle }} />
          </div>
        )}
      </div>
      {importing && <LeadImportDialog onClose={() => setImporting(false)} />}
      {creating && <NewLeadDialog pipeline={pipeline?.id} onClose={() => setCreating(false)} />}
    </div>
  )
}
