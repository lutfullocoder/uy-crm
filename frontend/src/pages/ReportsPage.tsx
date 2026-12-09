import { Download, FileText } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useProjects, useUsers } from '../api/queries'
import { exportReport, reportReady, type ReportKind, type ReportParams } from '../api/reports'
import type { DashboardPeriod } from '../api/types'
import { Empty, ErrorBox, PageHeader } from '../components/ui'
import { FinanceTab } from './reports/FinanceTab'
import { ForecastTab } from './reports/ForecastTab'
import { KpiTab } from './reports/KpiTab'
import { LossesTab } from './reports/LossesTab'
import { MarketingTab } from './reports/MarketingTab'
import { PortraitTab } from './reports/PortraitTab'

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
  const users = useUsers(true)
  const projects = useProjects()
  const [exporting, setExporting] = useState<'xlsx' | 'pdf' | null>(null)
  const [exportError, setExportError] = useState<unknown>(null)
  const tab = TABS.find((t) => t.key === sp.get('tab'))?.key ?? 'marketing'
  const params: ReportParams = {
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

  return (
    <div className="p-4 md:p-6">
      <PageHeader title="Hisobotlar">
        <button className="btn-outline" onClick={() => download('xlsx')} disabled={!ready || exporting !== null}>
          <Download size={16} /> {exporting === 'xlsx' ? 'Tayyorlanmoqda…' : 'Excel'}
        </button>
        <button className="btn-outline" onClick={() => download('pdf')} disabled={!ready || exporting !== null}>
          <FileText size={16} /> {exporting === 'pdf' ? 'Tayyorlanmoqda…' : 'PDF'}
        </button>
      </PageHeader>

      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-line" role="tablist" aria-label="Hisobot">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => set({ tab: t.key === 'marketing' ? undefined : t.key })}
            className={`shrink-0 border-b-2 px-4 py-2 text-sm font-medium ${tab === t.key ? 'border-primary text-primary-text' : 'border-transparent text-muted hover:text-text'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {usesPeriod && (
          <div className="flex overflow-x-auto rounded-lg border border-line bg-panel p-1" role="group" aria-label="Davr">
            {PERIODS.map(([k, label]) => (
              <button
                key={k}
                aria-pressed={params.period === k}
                className={`h-8 shrink-0 rounded-lg px-4 text-sm ${params.period === k ? 'bg-primary font-semibold text-white' : 'text-muted hover:text-text'}`}
                onClick={() => set({ period: k === 'month' ? undefined : k })}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {usesPeriod && params.period === 'custom' && (
          <>
            <input type="date" className="input w-auto" aria-label="Sanadan" value={params.date_from ?? ''} onChange={(e) => set({ date_from: e.target.value })} />
            <input type="date" className="input w-auto" aria-label="Sanagacha" value={params.date_to ?? ''} onChange={(e) => set({ date_to: e.target.value })} />
          </>
        )}
        <select className="input w-auto" value={params.user ?? ''} onChange={(e) => set({ user: e.target.value })} aria-label="Xodim">
          <option value="">Barcha xodimlar</option>
          {users.data?.results.filter((u) => u.role !== 'rop').map((u) => (
            <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
          ))}
        </select>
        {usesProject && (projects.data?.length ?? 0) > 1 && (
          <select className="input w-auto" value={params.project ?? ''} onChange={(e) => set({ project: e.target.value })} aria-label="Loyiha">
            <option value="">Barcha loyihalar</option>
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        )}
      </div>

      {exportError != null && <div className="mb-4"><ErrorBox error={exportError} /></div>}

      {!ready ? (
        <Empty>Davr boshlanishi va tugashini tanlang</Empty>
      ) : (
        <div key={tab}>
          {tab === 'marketing' && <MarketingTab params={params} set={set} />}
          {tab === 'kpi' && <KpiTab params={params} />}
          {tab === 'finance' && <FinanceTab params={params} />}
          {tab === 'losses' && <LossesTab params={params} />}
          {tab === 'portrait' && <PortraitTab params={params} set={set} />}
          {tab === 'forecast' && <ForecastTab params={params} />}
        </div>
      )}
    </div>
  )
}
