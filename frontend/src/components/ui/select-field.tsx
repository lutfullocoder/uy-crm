import * as React from "react"
import { cn } from "@/lib/utils"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

/** Radix Select bo'sh qiymatli bandni qabul qilmaydi — "Hammasi" kabi bandlar shu belgi bilan saqlanadi. */
const EMPTY = "__empty__"

type Opt = { value: string; label: React.ReactNode; disabled: boolean }

/** `<option>` bolalarini (map, fragment ichidagilarini ham) bandlar ro'yxatiga aylantiradi. */
function collect(children: React.ReactNode, out: Opt[] = []): Opt[] {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return
    const props = child.props as { value?: string | number; children?: React.ReactNode; disabled?: boolean }
    if (child.type === React.Fragment) {
      collect(props.children, out)
      return
    }
    if (child.type === "option") {
      const value = props.value ?? (typeof props.children === "string" ? props.children : "")
      out.push({ value: String(value), label: props.children, disabled: !!props.disabled })
    }
  })
  return out
}

interface SelectFieldProps {
  value?: string | number | null
  /** Oddiy `<select>` bilan bir xil: `e.target.value` — tanlangan qiymat (bo'sh band uchun ''). */
  onChange?: (e: { target: { value: string } }) => void
  children: React.ReactNode
  id?: string
  name?: string
  className?: string
  required?: boolean
  disabled?: boolean
  placeholder?: string
  "aria-label"?: string
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}

/**
 * shadcn Select ustidagi ixcham o'ram: bandlar `<option>` bilan yoziladi, qiymat va `onChange`
 * oddiy select kabi ishlaydi. Bo'sh qiymatli faol band "Hammasi" sifatida tanlanadi;
 * bo'sh qiymatli o'chiq band esa placeholder ("Tanlang") bo'ladi.
 */
function SelectField({ value, onChange, children, className, placeholder, required, disabled, name, id, ...aria }: SelectFieldProps) {
  const options = collect(children)
  const emptyOpt = options.find((o) => o.value === "")
  const items = options.filter((o) => !(o.value === "" && o.disabled))
  const raw = value == null ? "" : String(value)
  // `placeholder` berilsa bo'sh qiymatda u ko'rinadi, bo'sh band esa ro'yxatda "tozalash" bo'lib qoladi.
  const current = raw === "" ? (emptyOpt && !emptyOpt.disabled && !placeholder ? EMPTY : "") : raw
  const hint = placeholder ?? (emptyOpt?.disabled ? emptyOpt.label : undefined)

  return (
    <Select
      value={current}
      onValueChange={(v) => onChange?.({ target: { value: v === EMPTY ? "" : v } })}
      required={required}
      disabled={disabled}
      name={name}
    >
      <SelectTrigger id={id} className={cn("w-full min-w-0 max-md:text-base", className)} {...aria}>
        <SelectValue placeholder={hint} />
      </SelectTrigger>
      <SelectContent position="popper" className="max-h-72 min-w-(--radix-select-trigger-width)">
        {items.map((o) => (
          <SelectItem key={o.value || EMPTY} value={o.value || EMPTY} disabled={o.disabled}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export { SelectField }
