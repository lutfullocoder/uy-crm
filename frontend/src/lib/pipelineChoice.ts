import { usePipelines } from '../api/queries'

/** Filtr tanlovlari qatori: telefonda ikki ustun (toq oxirgisi to'liq), kompyuterda yonma-yon (DESIGN.md §7). */
export const FILTER_SELECTS = 'grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center max-sm:[&>*:last-child:nth-child(odd)]:col-span-2'
export const FILTER_SELECT = 'max-sm:min-h-11 max-sm:text-sm sm:w-auto sm:max-w-56'

/** URL'dagi ?pipeline= — faqat faol voronka; noma'lum yoki nofaol bo'lsa «Barcha voronkalar». */
export function usePipelineChoice(raw: string | null) {
  const { data } = usePipelines()
  const pipelines = (data ?? []).filter((p) => p.is_active)
  const value = raw && (!data || (pipelines.length > 1 && pipelines.some((p) => String(p.id) === raw))) ? raw : undefined
  return { pipelines, value }
}
