/** Qo'ng'iroqlar, uchrashuvlar, bron/sotuv va kvartiralar uchun so'rovlar. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, listOf } from './client'
import type { Apartment, Booking, Call, DayOff, DaySlots, Installment, Meeting, Paginated, Product, Sale, WorkSchedule } from './types'

function useInvalidate() {
  const qc = useQueryClient()
  return (...keys: string[]) => keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
}

// ---- Telefoniya ----

export const useCalls = (lead: number) =>
  useQuery({
    queryKey: ['calls', lead],
    queryFn: () => api<Paginated<Call>>('/telephony/calls/', { query: { lead } }),
  })

export const fetchRecording = (id: number) => api<{ url: string }>(`/telephony/calls/${id}/recording/`)

export function useOriginate() {
  return useMutation({
    mutationFn: (body: { lead: number; phone?: string }) =>
      api<{ phone: string; extension: string }>('/telephony/calls/originate/', { method: 'POST', body }),
  })
}

// ---- Bron va sotuv ----

export type DealKind = 'bookings' | 'sales'

export const useBookings = (query: Record<string, string | number | undefined>, enabled = true) =>
  useQuery({
    queryKey: ['bookings', query],
    queryFn: () => api<Paginated<Booking> | Booking[]>('/realty/bookings/', { query }),
    select: (d) => listOf(d),
    enabled,
  })

export const useSales = (query: Record<string, string | number | undefined>, enabled = true) =>
  useQuery({
    queryKey: ['sales', query],
    queryFn: () => api<Paginated<Sale> | Sale[]>('/realty/sales/', { query }),
    select: (d) => listOf(d),
    enabled,
  })

const DEAL_KEYS = ['bookings', 'sales', 'chessboard', 'buildings', 'apartment', 'lead', 'leads', 'contracts', 'contract']

export function useCreateDeal(kind: DealKind) {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: (body: { lead: number; apartment?: number; product?: number; amount?: string; days?: number; price?: string }) =>
      api<Booking | Sale>(`/realty/${kind}/`, { method: 'POST', body }),
    onSuccess: () => inv(...DEAL_KEYS),
  })
}

/** cancel {reason, refund_amount}, extend {days}, approve-cancel, reject-cancel */
export function useDealAction() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: ({ kind, id, action, body }: { kind: DealKind; id: number; action: string; body?: unknown }) =>
      api(`/realty/${kind}/${id}/${action}/`, { method: 'POST', body: body ?? {} }),
    onSuccess: () => inv(...DEAL_KEYS),
  })
}

// ---- Kvartiralar ----

export const useApartment = (id: number | undefined) =>
  useQuery({ queryKey: ['apartment', id], queryFn: () => api<Apartment>(`/realty/apartments/${id}/`), enabled: !!id })

export const useInstallment = (id: number | undefined, downPayment: string, months = '12,24,36') =>
  useQuery({
    queryKey: ['apartment', id, 'installment', downPayment, months],
    queryFn: () =>
      api<Installment[]>(`/realty/apartments/${id}/installment/`, {
        query: { down_payment: downPayment || undefined, months },
      }),
    enabled: !!id,
    placeholderData: keepPreviousData,
  })

// ---- Uchrashuvlar ----

export const useMeetings = (query: Record<string, string | number | undefined>, enabled = true) =>
  useQuery({
    queryKey: ['meetings', query],
    queryFn: () => api<Meeting[] | Paginated<Meeting>>('/meetings/', { query }),
    select: (d) => listOf(d),
    enabled,
    placeholderData: keepPreviousData,
  })

export const useSlots = (query: { date?: string; days?: number; office_manager?: number | string }, enabled = true) =>
  useQuery({
    queryKey: ['meetings', 'slots', query],
    queryFn: () => api<DaySlots[]>('/meetings/slots/', { query }),
    enabled,
    placeholderData: keepPreviousData,
  })

export function useCreateMeeting() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: (body: { lead: number; office_manager: number; starts_at: string; summary?: string; outside_schedule?: boolean }) =>
      api<Meeting>('/meetings/', { method: 'POST', body }),
    onSuccess: () => inv('meetings', 'lead', 'leads'),
  })
}

/** arrived, no-show, cancel {reason}, reschedule {starts_at, office_manager?} */
export function useMeetingAction() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: ({ id, action, body }: { id: number; action: string; body?: unknown }) =>
      api<Meeting>(`/meetings/${id}/${action}/`, { method: 'POST', body: body ?? {} }),
    onSuccess: () => inv('meetings', 'lead', 'leads', 'dashboard'),
  })
}

export const useWorkSchedules = (office_manager?: number) =>
  useQuery({
    queryKey: ['work-schedules', office_manager],
    queryFn: () => api<WorkSchedule[]>('/work-schedules/', { query: { office_manager } }),
  })

export const useDaysOff = (office_manager?: number) =>
  useQuery({
    queryKey: ['days-off', office_manager],
    queryFn: () => api<DayOff[]>('/days-off/', { query: { office_manager } }),
  })

/** Oddiy CRUD (ish jadvali, dam olish kunlari, sozlamalar ro'yxatlari). */
export function useCrud<T>(base: string, invalidateKey: string) {
  const qc = useQueryClient()
  const done = () => qc.invalidateQueries({ queryKey: [invalidateKey] })
  return {
    create: useMutation({ mutationFn: (body: unknown) => api<T>(`${base}/`, { method: 'POST', body }), onSuccess: done }),
    update: useMutation({
      mutationFn: ({ id, body }: { id: number; body: unknown }) => api<T>(`${base}/${id}/`, { method: 'PATCH', body }),
      onSuccess: done,
    }),
    remove: useMutation({ mutationFn: (id: number) => api(`${base}/${id}/`, { method: 'DELETE' }), onSuccess: done }),
  }
}

// ---- Mahsulotlar (kurs, xizmat, tovar) ----

/** Faol mahsulotlar katalogi: kvartirasiz sotuv shu ro'yxatdan. */
export const useProducts = () =>
  useQuery({
    queryKey: ['config', '/config/products/', {}],
    queryFn: () => api<Product[] | Paginated<Product>>('/config/products/'),
    select: (d) => listOf(d),
    staleTime: 5 * 60_000,
  })
