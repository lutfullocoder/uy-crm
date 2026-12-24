import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, api, listOf } from './client'
import type {
  Building,
  Dashboard,
  DashboardPeriod,
  Chessboard,
  Contact,
  Feed,
  Lead,
  LeadMoveRequest,
  Note,
  Paginated,
  Pipeline,
  PipelineCount,
  Project,
  ReferenceItem,
  StageSummary,
  SalesPlan,
  SalesPlanRequest,
  StaffRow,
  Task,
  TaskCounts,
  TaskCreateRequest,
  TaskType,
  User,
  TagCount,
} from './types'

export interface LeadFilters {
  q?: string
  /** Voronka (ro'yxat ko'rinishi uchun; kanban va summary uni alohida oladi) */
  pipeline?: number
  stage?: number[]
  source?: number[]
  responsible?: string
  office_manager?: string
  state?: string[]
  tag?: number[]
  task_status?: string
  created_from?: string
  created_to?: string
  /** Hisobotlardan o'tganda: sifat, yo'qotish sababi, yopilganmi ('true'/'false') */
  quality?: string
  loss_reason?: number[]
  is_closed?: string
  /** Yo'qotishlar hisobotidan: yopilgan sana oralig'i va etap turi ('lost') */
  closed_from?: string
  closed_to?: string
  stage_kind?: string
  ordering?: string
}

// ---- Ma'lumotnomalar ----

export const usePipelines = () =>
  useQuery({ queryKey: ['pipelines'], queryFn: () => api<Pipeline[]>('/config/pipelines/'), staleTime: 5 * 60_000 })

export const useSources = () =>
  useQuery({
    queryKey: ['references', 'source'],
    queryFn: () => api<ReferenceItem[]>('/config/references/', { query: { kind: 'source' } }),
    staleTime: 5 * 60_000,
  })

/** Yo'qotish sabablari (backend LOSS_REASON_KINDS bilan bir xil turlar). */
export const useLossReasons = () =>
  useQuery({
    queryKey: ['references', 'loss'],
    queryFn: () => api<ReferenceItem[]>('/config/references/'),
    staleTime: 5 * 60_000,
    select: (d) =>
      d.filter((r) => r.is_active !== false && ['refuse_reason', 'unqualified_reason', 'no_buy_reason'].includes(r.kind)),
  })

export const useOfficeManagers = () =>
  useQuery({
    queryKey: ['users', 'office_manager'],
    queryFn: () => api<Paginated<User>>('/users/', { query: { role: 'office_manager', is_active: true } }),
    staleTime: 5 * 60_000,
    select: (d) => d.results,
  })

export const useTaskTypes = () =>
  useQuery({ queryKey: ['task-types'], queryFn: () => api<TaskType[]>('/config/task-types/'), staleTime: 5 * 60_000 })

/** Faqat ROP uchun: boshqa rollarga /users/ yopiq bo'lishi mumkin. */
export const useUsers = (enabled: boolean) =>
  useQuery({
    queryKey: ['users'],
    queryFn: () => api<Paginated<User>>('/users/', { query: { is_active: true } }),
    enabled,
    staleTime: 5 * 60_000,
  })

// ---- Lidlar ----

export const useLeadSummary = (pipeline: number | undefined, filters: LeadFilters) =>
  useQuery({
    queryKey: ['leads', 'summary', pipeline, filters],
    queryFn: () => api<StageSummary[]>('/leads/summary/', { query: { pipeline, ...filters } }),
    enabled: !!pipeline,
    placeholderData: keepPreviousData,
  })

/** Menyudagi har voronka yonidagi ochiq lidlar soni (xodim doirasida). */
export const usePipelineCounts = (enabled = true) =>
  useQuery({
    queryKey: ['leads', 'pipeline-counts'],
    queryFn: () => api<PipelineCount[]>('/leads/pipeline-counts/'),
    enabled,
    refetchInterval: 60_000,
    select: (d) => new Map(d.map((r) => [r.pipeline, r.open])),
  })

/** Kanban: butun voronka bitta so'rov bilan (200 tagacha). Ko'p lidli ustun keyin o'zi sahifalanadi. */
export const BOARD_PAGE = 200
export const useBoardLeads = (pipeline: number, filters: LeadFilters) =>
  useQuery({
    queryKey: ['leads', 'board', pipeline, filters],
    queryFn: () =>
      api<Paginated<Lead>>('/leads/', {
        query: { ...filters, pipeline, page_size: BOARD_PAGE, ordering: filters.ordering || '-stage_changed_at' },
      }),
    placeholderData: keepPreviousData,
  })

/** Bitta kanban ustuni: etap bo'yicha sahifalab yuklash ("Ko'proq ko'rsatish" bosilgandan keyin). */
export const useStageLeads = (stage: number, filters: LeadFilters, enabled = true) =>
  useInfiniteQuery({
    enabled,
    queryKey: ['leads', 'stage', stage, filters],
    queryFn: ({ pageParam }) =>
      api<Paginated<Lead>>('/leads/', {
        query: { ...filters, stage: [stage], page: pageParam, page_size: 100, ordering: filters.ordering || '-stage_changed_at' },
      }),
    initialPageParam: 1,
    getNextPageParam: (last, all) => (last.next ? all.length + 1 : undefined),
    placeholderData: keepPreviousData,
  })

export const useLeadList = (filters: LeadFilters, page: number, enabled = true) =>
  useQuery({
    enabled,
    queryKey: ['leads', 'list', filters, page],
    queryFn: () => api<Paginated<Lead>>('/leads/', { query: { ...filters, page } }),
    placeholderData: keepPreviousData,
  })

/** Har teg bo'yicha lidlar soni — joriy filtrlar bilan (tanlangan teglarning o'zisiz). */
export const useTagCounts = (pipeline: number | undefined, filters: LeadFilters) =>
  useQuery({
    queryKey: ['leads', 'tag-counts', pipeline, filters],
    queryFn: () => api<TagCount[]>('/leads/tag-counts/', { query: { pipeline, ...filters, tag: undefined, ordering: undefined } }),
    placeholderData: keepPreviousData,
    select: (d) => new Map(d.map((r) => [r.tag, r.count])),
  })

export const useLead = (id: number) =>
  // Kartochka TZ 11: boshqa xodimning o'zgarishi 10 soniyada ko'rinadi (faqat sahifa ochiq turganda).
  useQuery({ queryKey: ['lead', id], queryFn: () => api<Lead>(`/leads/${id}/`), refetchInterval: 10_000 })

export type FeedFilter = '' | 'notes' | 'tasks' | 'calls' | 'system'

export const useLeadFeed = (id: number, only: FeedFilter = '') =>
  useInfiniteQuery({
    queryKey: ['lead', id, 'feed', only],
    queryFn: ({ pageParam }) =>
      api<Feed>(`/leads/${id}/feed/`, { query: { before: pageParam, limit: 50, only: only || undefined } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_before ?? undefined,
    refetchInterval: 10_000,
  })

export const useLeadTasks = (id: number) =>
  useQuery({
    queryKey: ['lead', id, 'tasks'],
    queryFn: () => api<Paginated<Task>>('/tasks/', { query: { lead: id, bucket: 'open' } }),
    refetchInterval: 10_000,
  })

function useInvalidateLead() {
  const qc = useQueryClient()
  return (id: number) => {
    qc.invalidateQueries({ queryKey: ['lead', id] })
    qc.invalidateQueries({ queryKey: ['leads'] })
    qc.invalidateQueries({ queryKey: ['tasks'] })
  }
}

export function useMoveLead() {
  const invalidate = useInvalidateLead()
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: LeadMoveRequest }) =>
      api<Lead>(`/leads/${id}/move/`, { method: 'POST', body }),
    onSettled: (_d, _e, v) => invalidate(v.id),
  })
}

/** Faqat ROP: lidni o'chirish (bron/sotuv/shartnomasi bo'lsa server rad etadi). */
export function useDeleteLead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api<void>(`/leads/${id}/`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leads'] }),
  })
}

/** Faqat ROP: `source` lid `id` ga qo'shiladi va o'chadi. */
export function useMergeLead(id: number) {
  const invalidate = useInvalidateLead()
  return useMutation({
    mutationFn: (source: number) => api<Lead>(`/leads/${id}/merge/`, { method: 'POST', body: { source } }),
    onSuccess: () => invalidate(id),
  })
}

export function useChangePipeline(id: number) {
  const invalidate = useInvalidateLead()
  return useMutation({
    mutationFn: (pipeline: number) => api<Lead>(`/leads/${id}/change-pipeline/`, { method: 'POST', body: { pipeline } }),
    onSuccess: () => invalidate(id),
  })
}

export function useUpdateLead(id: number) {
  const invalidate = useInvalidateLead()
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => api<Lead>(`/leads/${id}/`, { method: 'PATCH', body }),
    onSuccess: () => invalidate(id),
    // 409: boshqa xodim yangilagan — yangi qiymatlarni darhol ko'rsatish uchun.
    onError: (e) => e instanceof ApiError && e.status === 409 && invalidate(id),
  })
}

export function useUpdateContact(leadId: number) {
  const invalidate = useInvalidateLead()
  return useMutation({
    mutationFn: ({ id, full_name }: { id: number; full_name: string }) =>
      api<Contact>(`/contacts/${id}/`, { method: 'PATCH', body: { full_name } }),
    onSuccess: () => invalidate(leadId),
  })
}

export function useAddPhone(leadId: number) {
  const invalidate = useInvalidateLead()
  return useMutation({
    mutationFn: ({ id, phone }: { id: number; phone: string }) =>
      api<Contact>(`/contacts/${id}/phones/`, { method: 'POST', body: { phone } }),
    onSuccess: () => invalidate(leadId),
  })
}

export function useAddNote(leadId: number) {
  const invalidate = useInvalidateLead()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ file, ...body }: { text: string; is_pinned?: boolean; file?: File | null }) => {
      if (!file) return api<Note>('/notes/', { method: 'POST', body: { lead: leadId, ...body } })
      const fd = new FormData()
      fd.append('lead', String(leadId))
      fd.append('text', body.text)
      fd.append('is_pinned', body.is_pinned ? 'true' : 'false')
      fd.append('attachment', file)
      return api<Note>('/notes/', { method: 'POST', body: fd })
    },
    onSuccess: () => {
      invalidate(leadId)
      qc.invalidateQueries({ queryKey: ['lead-files', leadId] })
    },
  })
}

export function useAddTask(leadId?: number) {
  const invalidate = useInvalidateLead()
  return useMutation({
    mutationFn: (body: TaskCreateRequest) => api<Task>('/tasks/', { method: 'POST', body }),
    onSuccess: (_d, v) => invalidate(leadId ?? v.lead),
  })
}

export function useCompleteTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, result }: { id: number; result: string }) =>
      api(`/tasks/${id}/complete/`, { method: 'POST', body: { result } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks'] })
      qc.invalidateQueries({ queryKey: ['lead'] })
      qc.invalidateQueries({ queryKey: ['leads'] })
    },
  })
}

// ---- Vazifalar ----

export type TaskBucket = 'overdue' | 'today' | 'tomorrow' | 'later' | 'done'

/** `responsible`: 'all' (ROP — hamma xodimlar) yoki xodim id; bo'sh — shaxsiy. */
export const useTaskCounts = (responsible?: 'all' | number, refetchInterval?: number) =>
  useQuery({
    queryKey: ['tasks', 'counts', responsible ?? 'me'],
    queryFn: () => api<TaskCounts>('/tasks/counts/', { query: { responsible } }),
    refetchInterval,
  })

/** ROP `all` bersa — hamma xodimlarning vazifalari. */
export const useTasks = (bucket: TaskBucket, page: number, all: boolean) =>
  useQuery({
    queryKey: ['tasks', bucket, page, all],
    queryFn: () => api<Paginated<Task>>('/tasks/', { query: { bucket, page, responsible: all ? 'all' : undefined } }),
    placeholderData: keepPreviousData,
  })

// ---- Uylar ----

export const useProjects = () =>
  useQuery({ queryKey: ['projects'], queryFn: () => api<Project[]>('/realty/projects/') })

export const useBuildings = (project?: number) =>
  useQuery({
    queryKey: ['buildings', project],
    queryFn: () => api<Building[]>('/realty/buildings/', { query: { project } }),
  })

export const useChessboard = (building: number | undefined, filters: Record<string, string>) =>
  useQuery({
    queryKey: ['chessboard', building, filters],
    queryFn: () => api<Chessboard>(`/realty/buildings/${building}/chessboard/`, { query: filters }),
    enabled: !!building,
    placeholderData: keepPreviousData,
  })

// ---- Dashboard ----

export interface DashboardParams {
  pipeline?: string
  period: DashboardPeriod
  date_from?: string
  date_to?: string
  user?: string
  project?: string
}

export const useDashboard = (params: DashboardParams) =>
  useQuery({
    queryKey: ['dashboard', params],
    queryFn: () => api<Dashboard>('/dashboard/', { query: { ...params } }),
    enabled: params.period !== 'custom' || (!!params.date_from && !!params.date_to),
    placeholderData: keepPreviousData,
  })

export const useDashboardStaff = (params: DashboardParams, enabled: boolean) =>
  useQuery({
    queryKey: ['dashboard', 'staff', params],
    queryFn: () => api<StaffRow[]>('/dashboard/staff/', { query: { ...params } }),
    enabled: enabled && (params.period !== 'custom' || (!!params.date_from && !!params.date_to)),
    placeholderData: keepPreviousData,
  })

export const usePlans = (month: string) =>
  useQuery({
    queryKey: ['plans', month],
    queryFn: () => api<Paginated<SalesPlan> | SalesPlan[]>('/dashboard/plans/', { query: { month } }),
    select: (d) => listOf(d),
  })

export function useSavePlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: SalesPlanRequest }) =>
      id ? api<SalesPlan>(`/dashboard/plans/${id}/`, { method: 'PATCH', body }) : api<SalesPlan>('/dashboard/plans/', { method: 'POST', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['plans'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

export function useDeletePlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api(`/dashboard/plans/${id}/`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['plans'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}
