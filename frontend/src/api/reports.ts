import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, downloadFile, buildQuery, listOf } from './client'
import type {
  AdSpend,
  AdSpendRequest,
  DashboardPeriod,
  FinanceReport,
  ForecastReport,
  KpiRow,
  LossesReport,
  MarketingReport,
  Paginated,
  PortraitReport,
} from './types'

export type ReportKind = 'marketing' | 'portrait' | 'losses' | 'finance' | 'kpi' | 'forecast'

export interface ReportParams {
  period: DashboardPeriod
  date_from?: string
  date_to?: string
  user?: string
  project?: string
  group_by?: 'source' | 'campaign'
  basis?: 'leads' | 'buyers'
}

interface ReportData {
  marketing: MarketingReport
  portrait: PortraitReport
  losses: LossesReport
  finance: FinanceReport
  kpi: KpiRow[]
  forecast: ForecastReport
}

/** Faqat shu hisobotga tegishli parametrlar — boshqa tab parametri o'zgarganda keraksiz so'rov ketmasin. */
function paramsFor(kind: ReportKind, p: ReportParams) {
  const { group_by, basis, ...common } = p
  if (kind === 'marketing') return { ...common, group_by }
  if (kind === 'portrait') return { ...common, basis }
  return common
}

export const reportReady = (p: ReportParams) => p.period !== 'custom' || (!!p.date_from && !!p.date_to)

export const useReport = <K extends ReportKind>(kind: K, params: ReportParams) => {
  const query = paramsFor(kind, params)
  return useQuery({
    queryKey: ['reports', kind, query],
    queryFn: () => api<ReportData[K]>(`/reports/${kind}/`, { query: { ...query } }),
    enabled: reportReady(params),
    placeholderData: keepPreviousData,
  })
}

export const exportReport = (kind: ReportKind, params: ReportParams, file_format: 'xlsx' | 'pdf' = 'xlsx') =>
  downloadFile(`/reports/export/${buildQuery({ report: kind, file_format, ...paramsFor(kind, params) })}`)

// ---- Reklama xarajati ----

export const useAdSpend = (month: string) =>
  useQuery({
    queryKey: ['ad-spend', month],
    queryFn: () => api<Paginated<AdSpend> | AdSpend[]>('/reports/ad-spend/', { query: { month, page_size: 200 } }),
    select: (d) => listOf(d),
  })

export function useSaveAdSpend() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: AdSpendRequest }) =>
      id
        ? api<AdSpend>(`/reports/ad-spend/${id}/`, { method: 'PATCH', body })
        : api<AdSpend>('/reports/ad-spend/', { method: 'POST', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ad-spend'] })
      qc.invalidateQueries({ queryKey: ['reports', 'marketing'] })
    },
  })
}

export function useDeleteAdSpend() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api(`/reports/ad-spend/${id}/`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ad-spend'] })
      qc.invalidateQueries({ queryKey: ['reports', 'marketing'] })
    },
  })
}
