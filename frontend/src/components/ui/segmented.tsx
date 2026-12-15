import type { ReactNode } from 'react'
import { ToggleGroup } from 'radix-ui'
import { cn } from '@/lib/utils'

export interface SegmentItem<T extends string> {
  value: T
  label: ReactNode
  /** Ekran o'quvchi uchun nom (label faqat ikonka bo'lsa). */
  ariaLabel?: string
  count?: number | null
}

/**
 * Segment almashtirgich (ko'rinish, davr, holat filtri) — hamma sahifada bitta.
 * Bittasi doim tanlangan: qayta bosish tanlovni olib tashlamaydi.
 */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  items,
  label,
  className,
}: {
  value: T
  onChange: (v: T) => void
  items: SegmentItem<T>[]
  label: string
  className?: string
}) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v as T)}
      aria-label={label}
      className={cn('inline-flex h-9 max-w-full shrink-0 items-center gap-0.5 overflow-x-auto overflow-y-hidden rounded-lg bg-panel-2 p-[3px] max-md:h-auto', className)}
    >
      {items.map((it) => (
        <ToggleGroup.Item
          key={it.value}
          value={it.value}
          aria-label={it.ariaLabel}
          className={cn(
            'inline-flex h-full shrink-0 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap text-muted transition-colors duration-150',
            'hover:text-text focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-none',
            'data-[state=on]:bg-panel data-[state=on]:text-text data-[state=on]:shadow-sm dark:data-[state=on]:bg-input/40',
            '[&_svg]:size-4 [&_svg]:shrink-0',
          )}
        >
          {it.label}
          {it.count != null && <span className="text-xs text-muted tabular-nums">{it.count}</span>}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}
