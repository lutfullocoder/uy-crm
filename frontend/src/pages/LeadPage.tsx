import { ArrowLeft, Check, Merge, MoreHorizontal, Search, Trash2, Building2, CalendarDays, Info, CheckSquare, MessageSquare, PhoneCall, ScrollText, Wallet, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { useCustomFields } from '../api/config'
import { useDeleteLead, useLead, useMergeLead, useMoveLead, usePipelines } from '../api/queries'
import { useAuth } from '../auth/AuthContext'
import { useConfirm } from '../components/confirmContext'
import type { Stage } from '../api/types'
import { MoveDialog } from '../components/MoveDialog'
import { needsDialog } from '../lib/stageRules'
import { ErrorBox, Modal, PageLoader } from '../components/ui'
import { phone } from '../lib/format'
import { Composer } from './lead/Composer'
import { ContactBlock } from './lead/ContactBlock'
import { Feed } from './lead/Feed'
import { CallsCard } from './lead/CallsCard'
import { DealsCard } from './lead/DealsCard'
import { MeetingsCard } from './lead/MeetingsCard'
import { PurchaseCard } from './lead/PurchaseCard'
import { QuickInfo } from './lead/QuickInfo'
import { CustomFieldsCard } from './lead/CustomFieldsCard'
import { FilesCard } from './lead/FilesCard'
import { DuplicateWarning } from './lead/DuplicateWarning'
import { LeadStats } from './lead/LeadStats'
import { ScriptPanel } from './lead/ScriptPanel'
import { CallButton } from './lead/CallFlow'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type PanelKey = 'info' | 'script' | 'calls' | 'meetings' | 'realty' | 'payments'

const RAIL: { key: PanelKey; label: string; icon: LucideIcon }[] = [
  { key: 'info', label: 'Qisqa', icon: Info },
  { key: 'script', label: 'Skript', icon: ScrollText },
  { key: 'calls', label: "Qo'ng'iroq", icon: PhoneCall },
  { key: 'meetings', label: 'Uchrashuv', icon: CalendarDays },
  { key: 'realty', label: 'Kvartira', icon: Building2 },
  { key: 'payments', label: "To'lov", icon: Wallet },
]

/** O'ngdan ochiladigan 360px panel (telefonda to'liq kenglik). */
function SidePanel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('[role="dialog"][aria-modal]') && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-line bg-card-feed shadow-lg sm:w-[360px]" aria-label={title}>
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-card-head px-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Button variant="ghost" className="w-10 px-0" onClick={onClose} aria-label="Panelni yopish">
          <X size={18} />
        </Button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">{children}</div>
    </aside>
  )
}

export function LeadPage() {
  const id = Number(useParams().id)
  const lead = useLead(id)
  const pipelines = usePipelines()
  const move = useMoveLead()
  const customFields = useCustomFields()
  const [dialogStage, setDialogStage] = useState<Stage | null>(null)
  const [dialogError, setDialogError] = useState<unknown>(null)
  const [composerTab, setComposerTab] = useState<'note' | 'task'>('note')
  const [composerKey, setComposerKey] = useState(0)
  const [panel, setPanel] = useState<PanelKey | null>(null)
  const [tab, setTab] = useState<'info' | 'activity'>('info')
  const [merging, setMerging] = useState(false)
  const stripRef = useRef<HTMLDivElement>(null)
  const remove = useDeleteLead()
  const navigate = useNavigate()
  const confirm = useConfirm()
  const isRop = useAuth().hasRole('rop')

  const stageId = lead.data?.stage.id
  useEffect(() => {
    // Joriy etap ko'rinadigan joyga keltiriladi (TZ 4).
    stripRef.current?.querySelector('[data-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [stageId, pipelines.data])

  if (lead.isPending) return <PageLoader />
  if (lead.isError) return <div className="p-6"><ErrorBox error={lead.error} onRetry={() => lead.refetch()} /></div>
  const l = lead.data
  const stages = (pipelines.data?.find((p) => p.id === l.pipeline)?.stages ?? [])
    .filter((s) => s.is_active)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))

  function changeStage(stageId: number) {
    const stage = stages.find((s) => s.id === stageId)
    if (!stage || stage.id === l.stage.id) return
    if (needsDialog(stage, l, customFields.data)) {
      setDialogError(null)
      setDialogStage(stage)
    }
    else
      move.mutate(
        { id: l.id, body: { stage: stage.id } },
        {
          onError: (err) => {
            if (err instanceof ApiError && err.status === 400) {
              setDialogError(err)
              setDialogStage(stage)
            }
          },
        },
      )
  }

  async function removeLead() {
    const ok = await confirm({
      title: `Lid #${l.id} o'chirilsinmi?`,
      message: "Lid, uning izohlari, vazifalari va lentasi butunlay o'chadi. Bron, sotuv yoki shartnomasi bo'lsa o'chirilmaydi. Takror lid bo'lsa, o'chirish o'rniga birlashtiring.",
      confirmLabel: "O'chirish",
      danger: true,
    })
    if (ok) remove.mutate(l.id, { onSuccess: () => navigate('/leads') })
  }

  function openComposer(tab: 'note' | 'task') {
    setComposerTab(tab)
    setComposerKey((k) => k + 1)
    document.getElementById('composer')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const mainPhone = l.contact.phones[0]
  const closed = l.stage.kind !== 'open'
  const canReopen = !closed || isRop
  const currentIdx = stages.findIndex((s) => s.id === l.stage.id)

  function goBack() {
    // Ro'yxatdan kelgan bo'lsa — o'sha filtr va sahifaga qaytadi (TZ 4).
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1)
    else navigate('/leads')
  }

  const info = (
    <div className="space-y-4">
      <DuplicateWarning lead={l} />
      <ContactBlock lead={l} />
      <QuickInfo lead={l} onAddTask={() => { setTab('activity'); openComposer('task') }} />
      <CustomFieldsCard lead={l} />
      <FilesCard leadId={l.id} />
    </div>
  )
  const activity = (
    <div className="space-y-4">
      <div id="composer">
        <Composer key={composerKey} leadId={l.id} initialTab={composerTab} />
      </div>
      {/* Tezkor bo'limlar: o'ngdan panel ochadi */}
      <nav className="flex gap-2 overflow-x-auto" aria-label="Tezkor bo'limlar">
        {RAIL.map(({ key, label, icon: Icon }) => (
          <Button key={key} variant={panel === key ? 'secondary' : 'outline'} size="sm" className="shrink-0" aria-pressed={panel === key}
            onClick={() => setPanel(panel === key ? null : key)}>
            <Icon /> {label}
          </Button>
        ))}
      </nav>
      <Card className="bg-card-feed p-4">
        <h3 className="mb-4 text-sm font-semibold">Voqealar lentasi</h3>
        <Feed leadId={l.id} />
      </Card>
    </div>
  )

  return (
    <div className="lead-scope min-h-full bg-card-feed pb-20 text-text md:pb-0">
      {/* A. Sarlavha va etap paneli — doim ko'rinadi */}
      <div className="sticky top-0 z-30 border-b border-line bg-card-head">
        <div className="flex items-center gap-2 px-4 py-2 md:px-6">
          <Button variant="ghost" className="w-10 px-0" onClick={goBack} aria-label="Lidlar ro'yxatiga qaytish">
            <ArrowLeft />
          </Button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-semibold leading-tight">{l.name || 'Nomsiz mijoz'}</div>
            <div className="truncate text-xs text-muted tabular-nums">
              Lid #{l.id} {mainPhone && `· ${phone(mainPhone)}`}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden md:block"><CallButton lead={l} /></div>
            <Button variant="outline" onClick={() => { setTab('activity'); openComposer('task') }} aria-label="Vazifa qo'yish">
              <CheckSquare /> <span className="hidden lg:inline">Vazifa</span>
            </Button>
            <Button variant="outline" onClick={() => { setTab('activity'); openComposer('note') }} aria-label="Izoh yozish">
              <MessageSquare /> <span className="hidden lg:inline">Izoh</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="w-10 px-0" aria-label="Boshqa amallar">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="lead-scope w-56">
                <DropdownMenuItem onSelect={() => navigate(`/leads?view=list&q=${encodeURIComponent(mainPhone ?? l.name ?? '')}`)}>
                  <Search /> Dublikat topish
                </DropdownMenuItem>
                {isRop && (
                  <>
                    <DropdownMenuItem onSelect={() => setMerging(true)}>
                      <Merge /> Boshqa lidni birlashtirish
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={removeLead}>
                      <Trash2 /> Lidni o'chirish
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {/* Etap paneli: o'tilganlari belgili, joriysi rangli va necha kun turgani bilan */}
        <div ref={stripRef} className="flex gap-1 overflow-x-auto px-4 pb-2 md:px-6" aria-label="Etaplar">
          {stages.map((s, i) => {
            const current = s.id === l.stage.id
            const passed = currentIdx >= 0 && i < currentIdx && s.kind === 'open'
            return (
              <button
                key={s.id}
                data-current={current || undefined}
                onClick={() => changeStage(s.id)}
                disabled={move.isPending || (!current && !canReopen)}
                className={cn(
                  'inline-flex h-11 shrink-0 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition md:h-8',
                  current
                    ? 'bg-stage font-semibold text-on-stage'
                    : passed
                      ? 'bg-panel-2 text-text hover:bg-line'
                      : 'bg-panel-2/50 text-muted hover:bg-line hover:text-text',
                )}
                aria-current={current ? 'step' : undefined}
                title={current ? 'Joriy etap' : canReopen ? `${s.name} etapiga o'tkazish` : 'Yopilgan lidni faqat ROP qayta ochadi'}
              >
                {passed && <Check size={12} aria-hidden />}
                {s.name}
                {current && <span className="ml-1 rounded bg-on-stage/15 px-1 tabular-nums">{l.days_in_stage} kun</span>}
              </button>
            )
          })}
        </div>
        {remove.isError && <div className="px-4 pb-2 md:px-6"><ErrorBox error={remove.error} /></div>}
        {move.isError && !dialogStage && <div className="px-4 pb-2 md:px-6"><ErrorBox error={move.error} /></div>}
      </div>

      {/* Telefon: ikki tab. Kompyuter: B (≈35%) | C (≈65%). */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as 'info' | 'activity')} className="px-4 pt-4 md:hidden">
        <TabsList className="w-full">
          <TabsTrigger value="info">Ma'lumotlar</TabsTrigger>
          <TabsTrigger value="activity">Faoliyat</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="grid items-start gap-6 p-4 md:grid-cols-[minmax(0,35fr)_minmax(0,65fr)] md:p-6">
        <div className={cn(tab !== 'info' && 'max-md:hidden')}>{info}</div>
        <div className={cn(tab !== 'activity' && 'max-md:hidden')}>{activity}</div>
      </div>

      {/* Telefonda «Qo'ng'iroq» pastda qotirilgan */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card-head p-3 md:hidden">
        <CallButton lead={l} block />
      </div>

      {panel === 'info' && <SidePanel title="Qisqa ma'lumot" onClose={() => setPanel(null)}><LeadStats lead={l} /></SidePanel>}
      {panel === 'script' && <SidePanel title="Skript" onClose={() => setPanel(null)}><ScriptPanel stageId={l.stage.id} /></SidePanel>}
      {panel === 'calls' && <SidePanel title="Qo'ng'iroqlar" onClose={() => setPanel(null)}><CallsCard leadId={l.id} /></SidePanel>}
      {panel === 'meetings' && <SidePanel title="Uchrashuvlar" onClose={() => setPanel(null)}><MeetingsCard leadId={l.id} /></SidePanel>}
      {panel === 'realty' && <SidePanel title="Kvartira" onClose={() => setPanel(null)}><DealsCard leadId={l.id} /></SidePanel>}
      {panel === 'payments' && (
        <SidePanel title="Shartnoma va to'lov" onClose={() => setPanel(null)}>
          <PurchaseCard leadId={l.id} empty />
        </SidePanel>
      )}

      {merging && <MergeDialog leadId={l.id} onClose={() => setMerging(false)} />}
      {dialogStage && (
        <MoveDialog lead={l} stage={dialogStage} initialError={dialogError} onClose={() => { setDialogStage(null); setDialogError(null) }} />
      )}
    </div>
  )
}

/** ROP: boshqa lidni (ID bo'yicha) shu lidga qo'shish — izoh, vazifa, fayl, qo'ng'iroqlar ko'chadi, u lid o'chadi. */
function MergeDialog({ leadId, onClose }: { leadId: number; onClose: () => void }) {
  const [source, setSource] = useState('')
  const merge = useMergeLead(leadId)
  const n = Number(source)
  return (
    <Modal title="Boshqa lidni birlashtirish" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => { e.preventDefault(); if (n > 0 && n !== leadId) merge.mutate(n, { onSuccess: onClose }) }}
      >
        <p className="text-sm text-muted">
          Ko'rsatilgan lidning izohlari, vazifalari, fayllari, qo'ng'iroqlari va telefonlari Lid #{leadId} ga ko'chadi, u lid esa o'chadi.
        </p>
        <div>
          <Label htmlFor="merge-src" className="mb-1.5">Qo'shiladigan lid ID</Label>
          <Input id="merge-src" inputMode="numeric" autoFocus value={source} onChange={(e) => setSource(e.target.value.replace(/\D/g, ''))} placeholder="Masalan 125" />
        </div>
        {merge.isError && <ErrorBox error={merge.error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Bekor qilish</Button>
          <Button type="submit" disabled={!(n > 0) || n === leadId || merge.isPending}>Birlashtirish</Button>
        </div>
      </form>
    </Modal>
  )
}
