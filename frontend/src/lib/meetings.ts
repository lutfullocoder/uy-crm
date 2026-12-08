export const MEETING_STATUS: Record<string, { label: string; cls: string }> = {
  scheduled: { label: 'Belgilangan', cls: 'bg-primary/10 text-primary-text border-primary/30' },
  arrived: { label: 'Keldi', cls: 'bg-success/15 text-success-text border-success/40' },
  no_show: { label: 'Kelmadi', cls: 'bg-danger/15 text-danger-text border-danger/40' },
  cancelled: { label: 'Bekor', cls: 'bg-panel-2 text-muted border-line line-through' },
}
