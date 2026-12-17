/** Sozlamalar (ROP): ro'yxatlar, etaplar, maydonlar, xodimlar, integratsiyalar. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, listOf } from './client'
import type { CompanySettings, CustomField, Paginated } from './types'

export const configKey = (path: string, query?: object) => ['config', path, query ?? {}]

export function useConfigList<T>(path: string, query?: Record<string, string | number | undefined>) {
  return useQuery({
    queryKey: configKey(path, query),
    queryFn: () => api<T[] | Paginated<T>>(path, { query }),
    select: (d) => listOf(d),
  })
}

/** Har qanday sozlama o'zgarganda: ro'yxatlar, voronka, foydalanuvchilar keshini yangilaymiz. */
function useInvalidateConfig() {
  const qc = useQueryClient()
  return () => {
    for (const k of ['config', 'pipelines', 'references', 'task-types', 'users', 'distribution']) qc.invalidateQueries({ queryKey: [k] })
  }
}

export function useConfigMutations<T>(path: string) {
  const inv = useInvalidateConfig()
  const base = path.replace(/\/$/, '')
  return {
    create: useMutation({ mutationFn: (body: unknown) => api<T>(`${base}/`, { method: 'POST', body }), onSuccess: inv }),
    update: useMutation({
      mutationFn: ({ id, body }: { id: number; body: unknown }) => api<T>(`${base}/${id}/`, { method: 'PATCH', body }),
      onSuccess: inv,
    }),
    remove: useMutation({ mutationFn: (id: number) => api(`${base}/${id}/`, { method: 'DELETE' }), onSuccess: inv }),
    reorder: useMutation({
      mutationFn: (body: { ids: number[]; pipeline?: number }) => api(`${base}/reorder/`, { method: 'POST', body }),
      onSuccess: inv,
    }),
    action: useMutation({
      mutationFn: ({ id, action, body }: { id: number; action: string; body?: unknown }) =>
        api<T>(`${base}/${id}/${action}/`, { method: 'POST', body: body ?? {} }),
      onSuccess: inv,
    }),
  }
}

/** Ro'yxatda elementni yuqoriga/pastga surish uchun yangi tartib. */
export function moved(ids: number[], id: number, dir: -1 | 1): number[] | null {
  const i = ids.indexOf(id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= ids.length) return null
  const r = [...ids]
  ;[r[i], r[j]] = [r[j], r[i]]
  return r
}

/** Faol qo'shimcha maydonlar (backend rolga ko'rinadiganlarini beradi: operatorga ofis bo'limi yo'q). */
export function useCustomFields(pipeline?: number | null) {
  return useQuery({
    queryKey: configKey('/config/fields/'),
    queryFn: () => api<CustomField[] | Paginated<CustomField>>('/config/fields/'),
    // `pipeline` berilsa — shu voronka lidlarida ko'rinadiganlari (bog'lanmaganlar hammada ko'rinadi).
    select: (d) => fieldsForPipeline(listOf(d), pipeline),
    staleTime: 5 * 60_000,
  })
}

/** Voronka lidlarida ko'rinadigan maydonlar: `pipelines` bo'sh — hammada, aks holda faqat ro'yxatdagilarda. */
export function fieldsForPipeline(list: CustomField[], pipeline?: number | null): CustomField[] {
  if (!pipeline) return list
  return list.filter((f) => !f.pipelines?.length || f.pipelines.includes(pipeline))
}

/** Umumiy sozlamalar — hamma o'qiydi (o'zgartirish ROP). Kalit GeneralTab bilan bir xil. */
export function useCompanySettings() {
  return useQuery({ queryKey: ['config', 'settings'], queryFn: () => api<CompanySettings>('/config/settings/'), staleTime: 5 * 60_000 })
}

/** Ko'chmas mulk moduli (shaxmatka, kvartira, bron) yoqilganmi. Yuklanguncha — yo'q (tugmalar miltillamasin). */
export function useRealtyEnabled(): boolean {
  return useCompanySettings().data?.realty_enabled === true
}
