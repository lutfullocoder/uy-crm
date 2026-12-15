/** Shartnomalar, to'lovlar va shartnoma shablonlari. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, listOf } from './client'
import type { Contract, ContractCancelRequest, ContractTemplate, Paginated, Payment, Placeholder } from './types'

type Q = Record<string, string | number | boolean | undefined>

const KEYS = ['contracts', 'contract', 'payments']

function useInvalidate() {
  const qc = useQueryClient()
  return () => KEYS.forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
}

export const CONTRACT_STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: 'Loyiha', cls: 'bg-panel-2 text-muted' },
  signed: { label: 'Imzolangan', cls: 'bg-accent-subtle text-primary-text' },
  completed: { label: "To'liq to'langan", cls: 'bg-success/12 text-success-text' },
  cancelled: { label: 'Bekor qilingan', cls: 'bg-danger/10 text-danger-text' },
}

export const SCHEDULE_STATE: Record<string, { label: string; cls: string }> = {
  paid: { label: "To'langan", cls: 'text-success-text' },
  partial: { label: 'Qisman', cls: 'text-warning-text' },
  overdue: { label: "Muddati o'tgan", cls: 'text-danger-text font-medium' },
  upcoming: { label: 'Kutilmoqda', cls: 'text-muted' },
}

export const PAYMENT_STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Tasdiq kutmoqda', cls: 'bg-warning/12 text-warning-text' },
  approved: { label: 'Tasdiqlangan', cls: 'bg-success/12 text-success-text' },
  rejected: { label: 'Rad etilgan', cls: 'bg-danger/10 text-danger-text' },
}

export const PAYMENT_METHODS: Record<string, string> = {
  cash: 'Naqd',
  card: 'Karta',
  transfer: "O'tkazma",
  payme: 'Payme',
  click: 'Click',
}

// ---- Shartnomalar ----

export const useContracts = (query: Q, enabled = true) =>
  useQuery({
    queryKey: ['contracts', query],
    queryFn: () => api<Paginated<Contract> | Contract[]>('/contracts/', { query }),
    placeholderData: keepPreviousData,
    enabled,
  })

export const useContract = (id: number | null) =>
  useQuery({
    queryKey: ['contract', id],
    queryFn: () => api<Contract>(`/contracts/${id}/`),
    enabled: id != null,
  })

export function useSaveContract() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: Record<string, unknown> }) =>
      id
        ? api<Contract>(`/contracts/${id}/`, { method: 'PATCH', body })
        : api<Contract>('/contracts/', { method: 'POST', body }),
    onSuccess: inv,
  })
}

/** sign | generate */
export function useContractAction() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: ({ id, action }: { id: number; action: 'sign' | 'generate' }) =>
      api<Contract>(`/contracts/${id}/${action}/`, { method: 'POST' }),
    onSuccess: inv,
  })
}

/** Sotuvni (va shartnomani) bekor qilish. ROP — darhol, ofis menejeri — so'rov (`cancel_requested`). */
export function useCancelContract() {
  const qc = useQueryClient()
  const inv = useInvalidate()
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: ContractCancelRequest }) =>
      api<Contract>(`/contracts/${id}/cancel/`, { method: 'POST', body }),
    onSuccess: () => {
      inv()
      ;['sales', 'bookings', 'chessboard', 'apartment', 'lead'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
    },
  })
}

export function useDeleteContract() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: (id: number) => api(`/contracts/${id}/`, { method: 'DELETE' }),
    onSuccess: inv,
  })
}

export function useSetSchedule() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: ({ id, rows }: { id: number; rows: { due_date: string; amount: string }[] }) =>
      api<Contract>(`/contracts/${id}/schedule/`, { method: 'PUT', body: { rows } }),
    onSuccess: inv,
  })
}

// ---- To'lovlar ----

export const usePayments = (query: Q, enabled = true) =>
  useQuery({
    queryKey: ['payments', query],
    queryFn: () => api<Paginated<Payment> | Payment[]>('/payments/', { query }),
    placeholderData: keepPreviousData,
    enabled,
  })

export function useAddPayment() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: (fd: FormData) => api<Payment>('/payments/', { method: 'POST', body: fd }),
    onSuccess: inv,
  })
}

export function usePaymentReview() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason?: string }) => {
      if (reason == null) return api<Payment>(`/payments/${id}/approve/`, { method: 'POST' })
      const fd = new FormData()
      fd.append('reason', reason)
      return api<Payment>(`/payments/${id}/reject/`, { method: 'POST', body: fd })
    },
    onSuccess: inv,
  })
}

// ---- Shablonlar ----

export const useTemplates = () =>
  useQuery({
    queryKey: ['contract-templates'],
    queryFn: () => api<Paginated<ContractTemplate> | ContractTemplate[]>('/contract-templates/'),
    select: (d) => listOf(d),
  })

export const usePlaceholders = () =>
  useQuery({
    queryKey: ['contract-placeholders'],
    queryFn: () => api<Placeholder[]>('/contract-templates/placeholders/'),
    staleTime: Infinity,
  })

export function useTemplateMutations() {
  const qc = useQueryClient()
  const done = () => qc.invalidateQueries({ queryKey: ['contract-templates'] })
  return {
    upload: useMutation({
      mutationFn: ({ id, fd }: { id?: number; fd: FormData }) =>
        api<ContractTemplate>(id ? `/contract-templates/${id}/` : '/contract-templates/', { method: id ? 'PATCH' : 'POST', body: fd }),
      onSuccess: done,
    }),
    toggle: useMutation({
      mutationFn: ({ id, is_active }: { id: number; is_active: boolean }) =>
        api(`/contract-templates/${id}/`, { method: 'PATCH', body: { is_active } }),
      onSuccess: done,
    }),
  }
}
