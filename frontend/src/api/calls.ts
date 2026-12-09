import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from './client'
import type { Call, LiveCall, Paginated } from './types'

/** Menga hozir kelayotgan kiruvchi qo'ng'iroqlar. Oyna ochiq turganda 5 soniyada (WebSocket — F bosqichda). */
export const useLiveCalls = () =>
  useQuery({
    queryKey: ['calls', 'live'],
    queryFn: () => api<LiveCall[]>('/telephony/calls/live/'),
    refetchInterval: 5_000,
    refetchIntervalInBackground: false,
  })

export interface CallFilters {
  direction?: string
  status?: string
  user?: string
  date_from?: string
  date_to?: string
  phone?: string
  page?: number
}

export const useCallList = (f: CallFilters) =>
  useQuery({
    queryKey: ['calls', 'list', f],
    queryFn: () => api<Paginated<Call>>('/telephony/calls/', { query: { ...f, ordering: '-started_at' } }),
    placeholderData: keepPreviousData,
  })
