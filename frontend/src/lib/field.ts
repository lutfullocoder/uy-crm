/** Maydonga beriladigan atributlar: xato bo'lsa `aria-invalid` va xato matniga bog'lanish. */
export function fieldA11y(id: string, error?: string, required?: boolean) {
  return {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : undefined,
    'aria-required': required || undefined,
  } as const
}
