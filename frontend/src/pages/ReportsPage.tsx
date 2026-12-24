import { Download, FileText } from 'lucide-react'
import { SegmentedControl } from '@/components/ui/segmented'
import { useEffect, useRef, useState } from 'react'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useSearchParams } from 'react-router'
import { useProjects, useUsers } from '../api/queries'
import { exportReport, periodRange, reportReady, type ReportKind, type ReportParams } from '../api/reports'
import type { DashboardPeriod } from '../api/types'
import { Empty, ErrorBox, PageHeader, Spinner } from '../components/ui'
import { PipelineSelect } from '../components/PipelineSelect'
import { FILTER_SELECT, FILTER_SELECTS, usePipelineChoice } from '../lib/pipelineChoice'
import { period } from '../lib/format'
import { FinanceTab } from './reports/FinanceTab'
import { ForecastTab } from './reports/ForecastTab'
import { KpiTab } from './reports/KpiTab'
import { LossesTab } from './reports/LossesTab'
import { MarketingTab } from './reports/MarketingTab'
import { PortraitTab } from './reports/PortraitTab'
import { useRealtyEnabled } from '../api/config'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/ui/select-field'
import { Input } from '@/components/ui/input'

const PERIODS: [DashboardPeriod, string][] = [['today', 'Bugun'], ['yesterday', 'Kecha'], ['week', 'Hafta'], ['month', 'Oy'], ['custom', 'Davr']]

const TABS: { key: ReportKind; label: string }[] = [
  { key: 'marketing', label: 'Marketing' },
  { key: 'kpi', label: 'Xodimlar (KPI)' },
  { key: 'finance', label: 'Moliya' },
  { key: 'losses', label: "Yo'qotishlar" },
  { key: 'portrait', label: 'Mijoz portreti' },
  { key: 'forecast', label: 'Prognoz' },
]

/** Hisobotlar (faqat ROP): marketing, KPI, moliya, yo'qotishlar, mijoz portreti, sotuv prognozi + Excel eksport. */
export function ReportsPage() {
  const [sp, setSp] = useSearchParams()
  // Mijoz portreti (xona, maydon) — faqat ko'chmas mulk moduli bilan.
  const realty = useRealtyEnabled()
  const tabs = realty ? TABS : TABS.filter((t) => t.key !== 'portrait')
  const users = useUsers(true)
  const projects = useProjects()
  const [exporting, setExporting] = useState<'xlsx' | 'pdf' | null>(null)
  const [exportError, setExportError] = useState<unknown>(null)
  const tab = tabs.find((t) => t.key === sp.get('tab'))?.key ?? 'marketing'
  const activeTab = useRef<HTMLButtonElement>(null)
  // Telefonda faol tab ko'rinib tursin (gorizontal surilgan ro'yxatda).
  useEffect(() => {
    activeTab.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [tab])
  const { value: pipeline } = usePipelineChoice(sp.get('pipeline'))
  const params: ReportParams = {
    pipeline,
    period: (sp.get('period') as DashboardPeriod) || 'month',
    date_from: sp.get('date_from') || undefined,
    date_to: sp.get('date_to') || undefined,
    user: sp.get('user') || undefined,
    project: sp.get('project') || undefined,
    group_by: sp.get('group_by') === 'campaign' ? 'campaign' : undefined,
    basis: sp.get('basis') === 'buyers' ? 'buyers' : undefined,
  }

  function set(patch: Record<string, string | undefined>) {
    setSp((p) => {
      const n = new URLSearchParams(p)
      for (const [k, v] of Object.entries(patch)) {
        if (v) n.set(k, v)
        else n.delete(k)
      }
      return n
    }, { replace: true })
  }

  async function download(format: 'xlsx' | 'pdf') {
    setExporting(format)
    setExportError(null)
    try {
      await exportReport(tab, params, format)
    } catch (e) {
      setExportError(e)
    } finally {
      setExporting(null)
    }
  }

  const ready = reportReady(params)
  // Prognoz — hozirgi holat, davrga bog'liq emas; loyiha filtri faqat sotuv/moliya hisobotlariga ta'sir qiladi.
  const usesPeriod = tab !== 'forecast'
  const usesProject = tab === 'finance' || tab === 'portrait'
  const range = periodRange(params)
  const userId = Number(params.user)
  const selected = users.data?.results.find((u) => u.id === userId)
  const who = selected ? { id: selected.id, role: selected.role ?? 'operator' } : undefined

  const exportBtn = (format: 'xlsx' | 'pdf', label: string, Icon: typeof Download) => (
    <Button variant="outline" className="min-w-28" onClick={() => download(format)} disabled={!ready || exporting !== null} aria-busy={exporting === format}>
      {exporting === format ? <Spinner className="size-4" /> : <Icon size={16} />} {label}
    </Button>
  )

  return (
    <div className="page-container">
      <PageHeader title="Hisobotlar">
        {exportBtn('xlsx', 'Excel', Download)}
        {exportBtn('pdf', 'PDF', FileText)}
      </PageHeader>

      <Tabs value={tab} onValueChange={(v) => set({ tab: v === 'marketing' ? undefined : v })} className="mb-4">
        <TabsList variant="line" className="max-w-full justify-start overflow-x-auto" aria-label="Hisobot turi">
          {tabs.map((t) => (
            <TabsTrigger key={t.key} value={t.key} ref={tab === t.key ? activeTab : undefined} className="flex-none px-3">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {usesPeriod && (
          <SegmentedControl
            label="Davr"
            value={params.period ?? 'month'}
            onChange={(k) => set({ period: k === 'month' ? undefined : k })}
            items={PERIODS.map(([k, label]) => ({ value: k, label }))}
          />
        )}
        {usesPeriod && params.period === 'custom' && (
          <>
            <Input type="date" className="w-auto" aria-label="Sanadan" value={params.date_from ?? ''} onChange={(e) => set({ date_from: e.target.value })} />
            <Input type="date" className="w-auto" aria-label="Sanagacha" value={params.date_to ?? ''} onChange={(e) => set({ date_to: e.target.value })} />
          </>
        )}
        <div className={FILTER_SELECTS}>
          <PipelineSelect value={pipeline} onChange={(v) => set({ pipeline: v })} />
          <SelectField className={FILTER_SELECT} value={params.user ?? ''} onChange={(e) => set({ user: e.target.value })} aria-label="Xodim">
            <option value="">Barcha xodimlar</option>
            {users.data?.results.filter((u) => u.role !== 'rop').map((u) => (
              <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
            ))}
          </SelectField>
          {usesProject && (projects.data?.length ?? 0) > 1 && (
            <SelectField className={FILTER_SELECT} value={params.project ?? ''} onChange={(e) => set({ project: e.target.value })} aria-label="Loyiha">
              <option value="">Barcha loyihalar</option>
              {projects.data?.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </SelectField>
          )}
        </div>
        {usesPeriod && range && (
          <span className="text-sm text-muted tabular-nums">
            {period(range.from, range.to)}
          </span>
        )}
        {!usesPeriod && <span className="text-sm text-muted">Hozirgi holat — davr tanlanmaydi</span>}
      </div>

      {exportError != null && <div className="mb-4"><ErrorBox error={exportError} /></div>}

      {!ready ? (
        <Empty>Davr boshlanishi va tugashini tanlang</Empty>
      ) : (
        <div key={tab}>
          {tab === 'marketing' && <MarketingTab params={params} set={set} who={who} />}
          {tab === 'kpi' && <KpiTab params={params} />}
          {tab === 'finance' && <FinanceTab params={params} />}
          {tab === 'losses' && <LossesTab params={params} who={who} />}
          {tab === 'portrait' && <PortraitTab params={params} set={set} who={who} />}
          {tab === 'forecast' && <ForecastTab params={params} />}
        </div>
      )}
    </div>
  )
}
