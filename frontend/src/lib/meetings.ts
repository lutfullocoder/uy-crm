/** Uchrashuv holati: matn, yorliq rangi (`cls`), chip chetidagi chiziq (`edge`) va nuqta (`dot`). */
export const MEETING_STATUS: Record<string, { label: string; cls: string; edge: string; dot: string }> = {
  scheduled: { label: 'Belgilangan', cls: 'bg-accent-subtle text-primary-text border-primary/25', edge: 'border-l-primary', dot: 'bg-primary-text' },
  arrived: { label: 'Keldi', cls: 'bg-success/12 text-success-text border-success/25', edge: 'border-l-success', dot: 'bg-success' },
  no_show: { label: 'Kelmadi', cls: 'bg-danger/10 text-danger-text border-danger/25', edge: 'border-l-danger', dot: 'bg-danger' },
  cancelled: { label: 'Bekor', cls: 'bg-panel-2 text-muted border-line line-through', edge: 'border-l-neutral', dot: 'bg-neutral' },
}
