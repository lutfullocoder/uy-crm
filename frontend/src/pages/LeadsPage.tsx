import { ChevronDown, Columns3, Download, List, MoreHorizontal, Plus, SlidersHorizontal, Upload } from 'lucide-react'
import { useState } from 'react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { SegmentedControl } from '@/components/ui/segmented'
import { cn } from '@/lib/utils'
import { SearchInput } from '../components/SearchInput'
import { ActiveFilters } from './leads/ActiveFilters'
import { useLeadList, useLeadSummary, usePipelines } from '../api/queries'
import { PipelineMenuItems } from '../components/PipelineNav'
import { currentPipeline, DEALS_LABEL } from '../lib/pipelines'
import { NewPipelineSheet } from './settings/NewPipelineSheet'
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
  const { filters, view, page, pipelineId, allPipelines, update, activeCount } = useLeadFilters()
  const pipelines = usePipelines()
  // Faol filtrlar chip bo'lib ko'rinadi — panel faqat bosilganda ochiladi.
  const [showFilters, setShowFilters] = useState(false)
  const [creating, setCreating] = useState(false)
  const [importing, setImporting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<unknown>(null)
  const { hasRole } = useAuth()
  const [newPipeline, setNewPipeline] = useState(false)
  const active = (pipelines.data ?? []).filter((p) => p.is_active)
  // URL'dagi voronka (?pipeline=), bo'lmasa yoki o'chirilgan bo'lsa — birinchi faoli.
  // ?pipeline=all — hisobot raqamidan ochilgan ro'yxat: hamma voronka birga, etapga bog'liq amallarsiz.
  const all = allPipelines && active.length > 1
  const current = all ? undefined : currentPipeline(pipelines.data, pipelineId)
  // Belgilangan lidlar voronkaga bog'liq: boshqasiga o'tilganda ommaviy amal ko'rinmaydigan lidlarga tegmasin.
  const [selection, setSelection] = useState<{ pipeline?: number; ids: Set<number> }>({ ids: new Set() })
  const selected = selection.pipeline === current?.id ? selection.ids : new Set<number>()
  const toggle = (ids: number[], on: boolean) => {
    const next = new Set(selected)
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
    setSelection({ pipeline: current?.id, ids: next })
  }
  const listFilters = { ...filters, stage: all ? undefined : filters.stage, pipeline: current?.id }
  const list = useLeadList(listFilters, page, all)
  const title = all ? 'Barcha voronkalar' : current?.name || DEALS_LABEL
  const summary = useLeadSummary(current?.id, { ...filters, stage: undefined })

  if (pipelines.isPending) return <PageLoader variant="columns" />
  if (pipelines.isError) return <div className="p-6"><ErrorBox error={pipelines.error} onRetry={() => pipelines.refetch()} /></div>

  const pipeline = current
  const stages = (pipeline?.stages ?? []).filter((s) => s.is_active).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const kanbanFilters = { ...filters, stage: undefined }
  // Jami son va summa (etaplar yig'indisi; ro'yxatda etap filtri ham hisobga olinadi).
  const sumRows = (summary.data ?? []).filter((r) => view === 'kanban' || !filters.stage?.length || filters.stage.includes(r.stage))
  const total = all ? (list.data?.count ?? 0) : sumRows.reduce((a, r) => a + r.count, 0)
  const usd = sumRows.reduce((a, r) => a + Number(r.amount_usd), 0)
  const uzs = sumRows.reduce((a, r) => a + Number(r.amount_uzs), 0)
  // Valyutalar qo'shilmaydi: har biri alohida ko'rsatiladi, summa yo'q bo'lsa —.
  const amounts = [usd ? money(usd, 'USD') : '', uzs ? money(uzs, 'UZS') : ''].filter(Boolean)

  async function exportLeads() {
    setExporting(true)
    setExportError(null)
    try {
      const f = view === 'kanban' ? kanbanFilters : listFilters
      await downloadFile(`/reports/leads-export/${buildQuery({ ...f, pipeline: pipeline?.id, ordering: undefined })}`)
    } catch (err) {
      setExportError(err)
    } finally {
      setExporting(false)
    }
  }

  const clearAll = () => update(Object.fromEntries(FILTER_KEYS.map((k) => [k, undefined])))
  const isRop = hasRole('rop')
  const openPipeline = (id: number) => update({ pipeline: id === active[0]?.id ? undefined : id, stage: undefined })

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-col gap-3 px-4 pt-4 pb-3 md:px-6 md:pt-5">
        <div className="flex flex-wrap items-center gap-2">
          {active.length > 1 || isRop ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="-ml-1.5 mr-1 flex h-9 min-w-0 items-center gap-1 rounded-md px-1.5 transition-colors hover:bg-panel-2 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none"
                  aria-label={`Voronka: ${title}. Almashtirish`}
                >
                  <h1 className="truncate text-lg font-semibold">{title}</h1>
                  <ChevronDown size={16} className="shrink-0 text-muted" aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-64">
                <PipelineMenuItems current={pipeline?.id} onSelect={openPipeline} onCreate={() => setNewPipeline(true)} />
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <h1 className="mr-1 truncate text-lg font-semibold">{title}</h1>
          )}
          {/* Telefonda ikkinchi qator: ko'rinish, qidiruv, filtr */}
          <div className="order-last h-0 basis-full sm:hidden" aria-hidden />
          <SegmentedControl
            label="Ko'rinish"
            value={view}
            onChange={(v) => update({ view: v === 'list' ? 'list' : undefined, ...(all && { pipeline: undefined }) })}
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
          {/* Jami: lidlar soni va summa — ajratilgan ixcham blokda */}
          <div
            className="ml-auto flex h-9 items-center rounded-lg border border-line bg-panel text-sm shadow-xs max-sm:h-8 max-sm:text-xs"
            aria-live="polite"
            aria-label={all ? `${total} ta lid` : `${total} ta lid, summa ${amounts.join(' va ') || "yo'q"}`}
          >
            <div className="flex items-baseline gap-1.5 px-3">
              <span className="text-muted max-sm:hidden">Lidlar</span>
              <span className="font-semibold text-text tabular-nums">{total}</span>
            </div>
            {!all && <div className="h-4 w-px bg-line" aria-hidden />}
            <div className={cn('flex items-baseline gap-1.5 px-3', all && 'hidden')}>
              <span className="text-muted max-sm:hidden">Summa</span>
              {amounts.length ? (
                amounts.map((a, i) => (
                  <span key={a} className="font-semibold whitespace-nowrap text-text tabular-nums">
                    {i > 0 && <span className="mr-1.5 font-normal text-faint">+</span>}
                    {a}
                  </span>
                ))
              ) : (
                <span className="text-muted">—</span>
              )}
            </div>
          </div>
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
        <ActiveFilters filters={listFilters} stages={stages} update={update} onClear={clearAll} />
      </div>
      {exportError != null && <div className="px-4 pb-4 md:px-6"><ErrorBox error={exportError} /></div>}
      <FiltersPanel
        open={showFilters}
        onOpenChange={setShowFilters}
        total={total}
        filters={filters}
        stages={stages}
        showStage={view === 'list' && !all}
        pipeline={pipeline?.id}
        update={update}
      />
      <div className="min-h-0 flex-1">
        {view === 'kanban' ? (
          pipeline ? (
            <Kanban stages={stages} pipeline={pipeline.id} filters={kanbanFilters} />
          ) : (
            <div className="p-6 text-sm text-muted">Voronka sozlanmagan.</div>
          )
        ) : (
          <div className="h-full overflow-auto px-4 pb-6 md:px-6">
            {selected.size > 0 && <BulkBar ids={[...selected]} stages={stages} onClear={() => setSelection({ ids: new Set() })} />}
            <LeadList
              filters={listFilters}
              page={page}
              setPage={(p) => update({ page: p })}
              setOrdering={(o) => update({ ordering: o })}
              stages={stages}
              pipelines={all ? pipelines.data : undefined}
              selection={{ ids: selected, toggle }}
              onReset={clearAll}
            />
          </div>
        )}
      </div>
      {newPipeline && <NewPipelineSheet pipelines={active} onClose={() => setNewPipeline(false)} onCreated={openPipeline} />}
      {importing && <LeadImportDialog pipeline={pipeline ?? active[0]} onClose={() => setImporting(false)} />}
      {creating && <NewLeadDialog pipeline={pipeline?.id} onClose={() => setCreating(false)} />}
    </div>
  )
}
