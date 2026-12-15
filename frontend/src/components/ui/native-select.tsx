import * as React from "react"
import { cn } from "@/lib/utils"

/** Brauzerning o'z <select> i, shadcn Input ko'rinishida (qidiruvsiz oddiy ro'yxatlar uchun). */
function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="native-select"
      className={cn(
        "h-9 w-full min-w-0 rounded-md border border-input bg-panel px-3 py-1 text-sm text-text shadow-xs transition-[color,box-shadow,border-color] duration-150 outline-none placeholder:text-faint hover:border-faint/60 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger aria-invalid:ring-danger/20 dark:bg-panel-2/40 max-md:text-base pr-8",
        className
      )}
      {...props}
    />
  )
}

export { NativeSelect }
