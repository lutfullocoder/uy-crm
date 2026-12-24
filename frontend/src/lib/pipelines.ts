import type { Pipeline } from '../api/types'

/** Bo'lim nomi (amoCRM'dagi «Сделки»). Yozuvning o'zi — «lid». Nomni almashtirish uchun shu bitta joy. */
export const DEALS_LABEL = 'Sdelkalar'

/** `?pipeline=all` — hisobot raqamidan ochilgan ro'yxat: hamma voronka birga (faqat ro'yxat ko'rinishi). */
export const ALL_PIPELINES = 'all'

/** Chap menyu bandi klasslari (DESIGN.md §6) — Layout va PipelineNav uchun umumiy. */
export const NAV_ITEM =
  'group/nav relative flex h-8 items-center gap-2.5 rounded-md text-sm transition-colors duration-150 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none'
export const NAV_ON = 'bg-panel font-medium text-text shadow-xs ring-1 ring-line ring-inset dark:bg-panel-2 dark:ring-0'
export const NAV_OFF = 'text-muted hover:bg-panel-2/70 hover:text-text dark:hover:bg-panel-2/60'

/** URL'dagi voronka (?pipeline=); bo'lmasa yoki o'chirilgan bo'lsa — birinchi faoli. */
export function currentPipeline(all: Pipeline[] | undefined, id?: number): Pipeline | undefined {
  const active = (all ?? []).filter((p) => p.is_active)
  return active.find((p) => p.id === id) ?? active[0] ?? all?.[0]
}
