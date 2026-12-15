export const MEETING_STATUS: Record<string, { label: string; cls: string }> = {
  scheduled: { label: 'Belgilangan', cls: 'bg-accent-subtle text-primary-text border-primary/25' },
  arrived: { label: 'Keldi', cls: 'bg-success/12 text-success-text border-success/25' },
  no_show: { label: 'Kelmadi', cls: 'bg-danger/10 text-danger-text border-danger/25' },
  cancelled: { label: 'Bekor', cls: 'bg-panel-2 text-muted border-line line-through' },
}
