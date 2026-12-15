import { useState, type ComponentProps } from 'react'
import { Input } from '@/components/ui/input'
import { formatPhoneInput } from '../lib/phoneMask'

type InputProps = Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'type'>

export function PhoneInput({ value, onChange, ...rest }: InputProps & { value: string; onChange: (v: string) => void }) {
  return (
    <Input
      {...rest}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      placeholder={rest.placeholder ?? '+998 90 123 45 67'}
      value={value}
      onChange={(e) => onChange(formatPhoneInput(e.target.value))}
    />
  )
}

/** "1500000.5" → "1 500 000,5" (ko'rinish). */
function groupMoney(raw: string): string {
  if (!raw) return ''
  const [int, frac] = raw.split('.')
  const g = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return frac !== undefined ? `${g},${frac}` : g
}

/** Ko'rinishdan toza raqam: "1 500 000,5" → "1500000.5" (2 xonagacha kasr). */
function cleanMoney(text: string): string {
  const t = text.replace(/\s/g, '').replace(',', '.')
  const m = t.match(/^(\d*)(\.?)(\d{0,2})/)
  if (!m) return ''
  return m[1] + (m[2] && m[1] ? '.' + m[3] : '')
}

/**
 * Summa: kiritishda minglik guruhlanadi ("1 500 000"), `onChange` ga toza raqam qatori ("1500000") beriladi.
 */
export function MoneyInput({ value, onChange, ...rest }: InputProps & { value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(() => groupMoney(value))
  // Tashqi qiymat o'zgargan bo'lsa (forma tozalandi, serverdan keldi) — o'shani ko'rsatamiz.
  const shown = cleanMoney(text) === value ? text : groupMoney(value)
  return (
    <Input
      {...rest}
      inputMode="decimal"
      className={`tabular-nums ${rest.className ?? ''}`}
      value={shown}
      onChange={(e) => {
        const clean = cleanMoney(e.target.value)
        // Oxiridagi vergul/nuqta yozilayotgan bo'lsa ko'rinishda qoladi
        const trailing = /[.,]$/.test(e.target.value) && clean && !clean.includes('.') ? ',' : ''
        setText(groupMoney(clean) + trailing)
        onChange(clean)
      }}
    />
  )
}
