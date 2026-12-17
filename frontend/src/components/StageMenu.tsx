import { Check } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { ApiError } from '../api/client'
import { useCustomFields } from '../api/config'
import { useMoveLead } from '../api/queries'
import type { Lead, Stage } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { needsDialog } from '../lib/stageRules'
import { MoveDialog } from './MoveDialog'
import { toast } from './toast'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

/**
 * Etapni tanlash menyusi (ro'yxat qatori va boshqa joylar uchun). Qoidalar kanban va kartadagidek:
 * shartli etapda to'ldirish oynasi ochiladi, backend 400 qaytarsa ham; yopilgan lidni faqat ROP ochadi.
 */
export function StageMenu({ lead, stages, children }: { lead: Lead; stages: Stage[]; children: ReactNode }) {
  const move = useMoveLead()
  const customFields = useCustomFields(lead.pipeline)
  const isRop = useAuth().hasRole('rop')
  const [dialog, setDialog] = useState<{ stage: Stage; error?: unknown } | null>(null)
  const canReopen = lead.stage.kind === 'open' || !lead.stage.kind || isRop

  function pick(stage: Stage) {
    if (stage.id === lead.stage.id) return
    if (needsDialog(stage, lead, customFields.data)) return setDialog({ stage })
    move.mutate(
      { id: lead.id, body: { stage: stage.id } },
      {
        onSuccess: () => toast(`«${stage.name}» etapiga o'tkazildi`),
        onError: (err) => {
          if (err instanceof ApiError && err.status === 400) setDialog({ stage, error: err })
          else toast(err.message, 'error')
        },
      },
    )
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild disabled={move.isPending}>
          {children}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-80 w-56 overflow-y-auto">
          {stages.map((s) => {
            const current = s.id === lead.stage.id
            return (
              <DropdownMenuItem key={s.id} disabled={!current && !canReopen} onSelect={() => pick(s)} className={cn(current && 'font-semibold')}>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color || 'var(--color-neutral)' }} aria-hidden />
                <span className="flex-1 truncate">{s.name}</span>
                {current && <Check className="text-primary-text" />}
              </DropdownMenuItem>
            )
          })}
          {!canReopen && <p className="px-2 py-1.5 text-xs text-muted">Yopilgan lidni faqat ROP qayta ochadi</p>}
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog && <MoveDialog lead={lead} stage={dialog.stage} initialError={dialog.error} onClose={() => setDialog(null)} />}
    </>
  )
}
