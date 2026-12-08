import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type { Notification, Paginated, TelegramLink } from './types'

const POLL = 30_000

export const useUnreadCount = () =>
  useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => api<{ unread: number }>('/notifications/unread-count/'),
    refetchInterval: POLL,
    refetchIntervalInBackground: false,
  })

export const useNotifications = () =>
  useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: () => api<Paginated<Notification>>('/notifications/'),
    refetchInterval: POLL,
  })

export function useReadNotification() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api(`/notifications/${id}/read/`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })
}

export function useReadAll() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api('/notifications/read-all/', { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })
}

export const useTelegramLink = (enabled: boolean) =>
  useQuery({ queryKey: ['telegram-link'], queryFn: () => api<TelegramLink>('/notifications/telegram-link/'), enabled })

export function useUnlinkTelegram() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api('/notifications/telegram-link/', { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['telegram-link'] })
      qc.invalidateQueries({ queryKey: ['me'] })
    },
  })
}
