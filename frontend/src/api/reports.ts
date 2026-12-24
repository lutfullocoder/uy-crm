import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, downloadFile, buildQuery, listOf } from './client'
import { ALL_PIPELINES } from '../lib/pipelines'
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
  pipeline?: string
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

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Davr sanalari — backend `resolve_period` bilan bir xil (hafta dushanbadan, oy 1-sanadan). */
export function periodRange(p: ReportParams): { from: string; to: string } | null {
  const today = new Date()
  if (p.period === 'custom') return p.date_from && p.date_to ? { from: p.date_from, to: p.date_to } : null
  if (p.period === 'yesterday') {
    const y = new Date(today)
    y.setDate(y.getDate() - 1)
    return { from: iso(y), to: iso(y) }
  }
  if (p.period === 'week') {
    const m = new Date(today)
    m.setDate(m.getDate() - ((m.getDay() + 6) % 7))
    return { from: iso(m), to: iso(today) }
  }
  if (p.period === 'month') return { from: iso(new Date(today.getFullYear(), today.getMonth(), 1)), to: iso(today) }
  return { from: iso(today), to: iso(today) }
}

/** Davrda yo'qotilgan lidlar ro'yxatiga havola (yopilgan sana bo'yicha — Yo'qotishlar hisobotidagi son bilan bir xil). */
export function lostLeadsUrl(p: ReportParams, extra: Record<string, string | number | undefined>, who?: { id: string | number; role: string }) {
  const range = periodRange(p)
  const owner = who ? (who.role === 'office_manager' ? { office_manager: who.id } : { responsible: who.id }) : {}
  return `/leads${buildQuery({ view: 'list', pipeline: p.pipeline ?? ALL_PIPELINES, stage_kind: 'lost', closed_from: range?.from, closed_to: range?.to, ...owner, ...extra })}`
}

/** Davrda yaratilgan lidlar ro'yxatiga havola (hisobot raqami bosilganda). `who` — xodim filtri. */
export function leadsUrl(p: ReportParams, extra: Record<string, string | number | undefined>, who?: { id: string | number; role: string }) {
  const range = periodRange(p)
  const owner = who ? (who.role === 'office_manager' ? { office_manager: who.id } : { responsible: who.id }) : {}
  return `/leads${buildQuery({ view: 'list', pipeline: p.pipeline ?? ALL_PIPELINES, created_from: range?.from, created_to: range?.to, ...owner, ...extra })}`
}
