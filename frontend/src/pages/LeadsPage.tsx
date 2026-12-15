import { Columns3, Download, List, MoreHorizontal, Plus, SlidersHorizontal, Upload } from 'lucide-react'
import { useState } from 'react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { SegmentedControl } from '@/components/ui/segmented'
import { cn } from '@/lib/utils'
import { SearchInput } from '../components/SearchInput'
import { ActiveFilters } from './leads/ActiveFilters'
import { useLeadSummary, usePipelines } from '../api/queries'
import { money } from '../lib/format'
import { ErrorBox, PageLoader, Spinner } from '../components/ui'
import { buildQuery, downloadFile } from '../api/client'
import { FiltersPanel } from './leads/FiltersPanel'
import { Kanban } from './leads/Kanban'
import { useAuth } from '../auth/AuthContext'
import { BulkBar } from './leads/BulkBar'
import { LeadImportDialog } from './leads/LeadImportDialog'
import { LeadList } from './leads/LeadList'
import { NewLeadDialog } from './leads/NewLeadDialog'
import { FILTER_KEYS, useLeadFilters } from './leads/useLeadFilters'
import { Button } from '@/components/ui/button'

export function LeadsPage() {
  const { filters, view, page, update, activeCount } = useLeadFilters()
  const pipelines = usePipelines()
  // Faol filtrlar chip bo'lib ko'rinadi — panel faqat bosilganda ochiladi.
  const [showFilters, setShowFilters] = useState(false)
  const [creating, setCreating] = useState(false)
  const [importing, setImporting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<unknown>(null)
  const { hasRole } = useAuth()
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const toggle = (ids: number[], on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
      return next
    })
  const firstPipeline = pipelines.data?.find((p) => p.is_active) ?? pipelines.data?.[0]
  const summary = useLeadSummary(firstPipeline?.id, { ...filters, stage: undefined })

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

  async function exportLeads() {
    setExporting(true)
    setExportError(null)
    try {
      const f = view === 'kanban' ? kanbanFilters : filters
      await downloadFile(`/reports/leads-export/${buildQuery({ ...f, pipeline: pipeline?.id, ordering: undefined })}`)
    } catch (err) {
      setExportError(err)
    } finally {
      setExporting(false)
    }
  }

  const clearAll = () => update(Object.fromEntries(FILTER_KEYS.map((k) => [k, undefined])))
  const isRop = hasRole('rop')

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-col gap-3 px-4 pt-4 pb-3 md:px-6 md:pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-1 truncate text-lg font-semibold">{pipeline?.name || 'Lidlar'}</h1>
          {/* Telefonda ikkinchi qator: ko'rinish, qidiruv, filtr */}
          <div className="order-last h-0 basis-full sm:hidden" aria-hidden />
          <SegmentedControl
            label="Ko'rinish"
            value={view}
            onChange={(v) => update({ view: v === 'list' ? 'list' : undefined })}
            items={[
              { value: 'kanban', ariaLabel: 'Kanban', label: <><Columns3 /> <span className="max-sm:sr-only">Kanban</span></> },
              { value: 'list', ariaLabel: "Ro'yxat", label: <><List /> <span className="max-sm:sr-only">Ro'yxat</span></> },
            ]}
            className="max-sm:order-last"
          />
          <SearchInput
            value={filters.q ?? ''}
            onChange={(v) => update({ q: v || undefined })}
            placeholder="Ism yoki telefon"
            label="Lid qidirish"
            className="max-sm:order-last max-sm:min-w-0 max-sm:flex-1 sm:w-64"
          />
          <Button
            variant="outline"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            aria-label={activeCount ? `Filtr, ${activeCount} ta faol` : 'Filtr'}
            className={cn('max-sm:order-last', showFilters && 'bg-panel-2')}
          >
            <SlidersHorizontal size={16} />
            <span className="max-sm:sr-only">Filtr</span>
            {activeCount > 0 && <span className="rounded-md bg-accent-subtle px-1.5 text-xs font-medium text-primary-text tabular-nums">{activeCount}</span>}
          </Button>
          <span className="ml-auto text-sm text-muted tabular-nums max-sm:text-xs" aria-live="polite">
            {total} ta · {amountText}
          </span>
          {isRop && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Boshqa amallar" disabled={exporting} aria-busy={exporting || undefined}>
                  {exporting ? <Spinner className="h-4 w-4" /> : <MoreHorizontal />}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem onSelect={exportLeads}>
                  <Download /> Excel'ga eksport (joriy filtr)
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setImporting(true)}>
                  <Upload /> Excel'dan import
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {/* Kompyuterda "+ Lid" yuqori panelda; telefonda shu yerda */}
          <Button className="md:hidden" size="icon" onClick={() => setCreating(true)} aria-label="Yangi lid qo'shish">
            <Plus />
          </Button>
        </div>
        {!showFilters && <ActiveFilters filters={filters} stages={stages} update={update} onClear={clearAll} />}
      </div>
      {exportError != null && <div className="px-4 pb-4 md:px-6"><ErrorBox error={exportError} /></div>}
      {showFilters && (
        <div className="shrink-0 px-4 pb-3 md:px-6">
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
          <div className="h-full overflow-auto px-4 pb-6 md:px-6">
            {selected.size > 0 && <BulkBar ids={[...selected]} stages={stages} onClear={() => setSelected(new Set())} />}
            <LeadList
              filters={filters}
              page={page}
              setPage={(p) => update({ page: p })}
              setOrdering={(o) => update({ ordering: o })}
              stages={stages}
              selection={{ ids: selected, toggle }}
              onReset={clearAll}
            />
          </div>
        )}
      </div>
      {importing && <LeadImportDialog onClose={() => setImporting(false)} />}
      {creating && <NewLeadDialog pipeline={pipeline?.id} onClose={() => setCreating(false)} />}
    </div>
  )
}
