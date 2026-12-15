export type ToastKind = 'success' | 'error' | 'info'
export interface ToastItem {
  id: number
  text: string
  kind: ToastKind
}

let items: ToastItem[] = []
let seq = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function dismiss(id: number) {
  items = items.filter((t) => t.id !== id)
  emit()
}

/** Qisqa xabar ekran pastida, 5 soniya: `toast('Saqlandi')`, `toast(err.message, 'error')`. */
export function toast(text: string, kind: ToastKind = 'success') {
  const id = ++seq
  items = [...items.slice(-2), { id, text, kind }]
  emit()
  setTimeout(() => dismiss(id), 5000)
}

export const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const snapshot = () => items
