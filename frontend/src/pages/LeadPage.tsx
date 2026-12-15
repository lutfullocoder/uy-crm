import { ArrowLeft, BarChart3, Check, ChevronDown, UserRound, Merge, MoreHorizontal, Search, Trash2, Building2, CalendarDays, CheckSquare, PhoneCall, ScrollText, Wallet, X, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
import { CustomFieldsSection } from './lead/CustomFieldsCard'
import { TagEditor } from './lead/TagEditor'
import { isEmptyValue } from '../lib/customFields'
import { FilesCard } from './lead/FilesCard'
import { DuplicateWarning } from './lead/DuplicateWarning'
import { LeadStats } from './lead/LeadStats'
import { NextTaskChip } from './lead/NextTaskChip'
import { ScriptPanel } from './lead/ScriptPanel'
import { CallButton } from './lead/CallFlow'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type PanelKey = 'script' | 'calls' | 'meetings' | 'realty' | 'payments'

const RAIL: { key: PanelKey; label: string; icon: LucideIcon }[] = [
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

type LeftTab = 'main' | 'office' | 'files' | 'contact' | 'stats'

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
  const [leftTab, setLeftTab] = useState<LeftTab>('main')
  const [merging, setMerging] = useState(false)
  const [focusTask, setFocusTask] = useState<{ id: number; n: number }>()
  const remove = useDeleteLead()
  const navigate = useNavigate()
  const confirm = useConfirm()
  const isRop = useAuth().hasRole('rop')

  if (lead.isPending) return <PageLoader />
  if (lead.isError) return <div className="p-6"><ErrorBox error={lead.error} onRetry={() => lead.refetch()} /></div>
  const l = lead.data
  const pipeline = pipelines.data?.find((p) => p.id === l.pipeline)
  const stages = (pipeline?.stages ?? [])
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

  function openComposer(t: 'note' | 'task') {
    setTab('activity')
    setComposerTab(t)
    setComposerKey((k) => k + 1)
  }

  function goBack() {
    // Ro'yxatdan kelgan bo'lsa — o'sha filtr va sahifaga qaytadi.
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1)
    else navigate('/leads')
  }

  const mainPhone = l.contact.phones[0]
  const closed = l.stage.kind !== 'open'
  const canReopen = !closed || isRop
  const currentIdx = stages.findIndex((s) => s.id === l.stage.id)
  const openStages = stages.filter((s) => s.kind === 'open')
  const openIdx = openStages.findIndex((s) => s.id === l.stage.id)
  const stageColor = l.stage.color || stages[currentIdx]?.color || 'var(--color-stage)'

  const data = (l.custom_data ?? {}) as Record<string, unknown>
  const sectionCount = (section: 'operator' | 'office') => {
    const list = (customFields.data ?? []).filter((f) => (f.section ?? 'operator') === section)
    return { total: list.length, filled: list.filter((f) => !isEmptyValue(data[f.code])).length }
  }
  const office = sectionCount('office')
  // Buyurtmachi qarori: chapda faqat Asosiy (mas'ul, manba, summa + mijoz maydonlari), Fayllar, Ofis.
  const leftTabs: { key: LeftTab; label: string; count?: string }[] = [
    { key: 'main', label: 'Asosiy' },
    { key: 'files', label: 'Fayllar' },
    ...(office.total ? [{ key: 'office' as const, label: 'Ofis', count: `${office.filled}/${office.total}` }] : []),
  ]
  const activeLeft = leftTabs.some((t) => t.key === leftTab) || leftTab === 'contact' || leftTab === 'stats' ? leftTab : 'main'

  return (
    <div className="flex h-full min-h-0 flex-col bg-card-feed text-text md:flex-row">
      {/* Chap panel: sarlavha, etap tanlash va maydonlar (amoCRM'dagi bitim paneli) */}
      <aside
        className={cn(
          'flex min-h-0 flex-col border-line bg-card-head md:w-[400px] md:shrink-0 md:border-r xl:w-[440px]',
          tab === 'info' ? 'max-md:flex-1' : 'max-md:shrink-0',
        )}
        aria-label="Lid ma'lumotlari"
      >
        <div className="shrink-0 space-y-3 border-b border-line px-4 pb-3 pt-3 max-md:space-y-2">
          <div className="flex items-start gap-1">
            <Button variant="ghost" className="-ml-2 w-10 shrink-0 px-0" onClick={goBack} aria-label="Lidlar ro'yxatiga qaytish">
              <ArrowLeft />
            </Button>
            <div className="min-w-0 flex-1 pt-0.5">
              <h1 className="text-xl font-bold leading-tight">
                <span className="block truncate">{l.name || l.contact.full_name || 'Nomsiz mijoz'}</span>
                {mainPhone && <span className="block truncate tabular-nums">{phone(mainPhone)}</span>}
              </h1>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="w-10 shrink-0 px-0" aria-label="Boshqa amallar">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onSelect={() => openComposer('task')}>
                  <CheckSquare /> Vazifa qo'yish
                </DropdownMenuItem>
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

          <div className={cn('flex flex-wrap items-center gap-2', tab === 'activity' && 'max-md:hidden')}>
            <span className="text-sm text-muted tabular-nums">#{l.id}</span>
            <TagEditor lead={l} compact />
          </div>

          {/* Etap: bosilsa ro'yxat ochiladi; ostida voronka bo'yicha jarayon chizig'i */}
          <div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  disabled={move.isPending}
                  className="-mx-2 block w-[calc(100%+1rem)] rounded-md px-2 py-1 text-left transition hover:bg-panel-2 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring disabled:opacity-60"
                  aria-label={`Etap: ${l.stage.name}. O'zgartirish`}
                >
                  {pipeline && <span className="block truncate text-sm text-muted">{pipeline.name}</span>}
                  <span className="flex items-center gap-2">
                    <span className="min-w-0 truncate text-lg font-bold">{l.stage.name}</span>
                    <span className="shrink-0 text-muted tabular-nums">({l.days_in_stage} kun)</span>
                    <ChevronDown size={16} className="ml-auto shrink-0 text-muted" />
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="max-h-80 w-[var(--radix-dropdown-menu-trigger-width)] overflow-y-auto">
                {stages.map((s) => {
                  const current = s.id === l.stage.id
                  return (
                    <DropdownMenuItem
                      key={s.id}
                      disabled={!current && !canReopen}
                      onSelect={() => changeStage(s.id)}
                      className={cn(current && 'font-semibold')}
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color || 'var(--color-neutral)' }} aria-hidden />
                      <span className="flex-1">{s.name}</span>
                      {current && <Check className="text-primary-text" />}
                    </DropdownMenuItem>
                  )
                })}
                {!canReopen && <p className="px-2 py-1.5 text-xs text-muted">Yopilgan lidni faqat ROP qayta ochadi</p>}
              </DropdownMenuContent>
            </DropdownMenu>
            <div className={cn('mt-2 flex gap-0.5', tab === 'activity' && 'max-md:hidden')} aria-hidden>
              {openStages.map((s, i) => (
                <span
                  key={s.id}
                  title={s.name}
                  className="h-1 flex-1 rounded-sm bg-line"
                  style={closed || (openIdx >= 0 && i <= openIdx) ? { background: stageColor } : undefined}
                />
              ))}
            </div>
            <div className="mt-3">
              <NextTaskChip
                leadId={l.id}
                onAdd={() => openComposer('task')}
                onOpen={(t) => { setTab('activity'); setFocusTask((f) => ({ id: t.id, n: (f?.n ?? 0) + 1 })) }}
              />
            </div>
            {remove.isError && <div className="mt-2"><ErrorBox error={remove.error} /></div>}
            {move.isError && !dialogStage && <div className="mt-2"><ErrorBox error={move.error} /></div>}
          </div>
        </div>

        {/* Telefon: «Ma'lumotlar | Faoliyat» */}
        <Tabs value={tab} onValueChange={(v) => setTab(v as 'info' | 'activity')} className="shrink-0 px-4 py-2 md:hidden">
          <TabsList className="w-full">
            <TabsTrigger value="info">Ma'lumotlar</TabsTrigger>
            <TabsTrigger value="activity">Faoliyat</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className={cn('flex min-h-0 flex-1 flex-col', tab !== 'info' && 'max-md:hidden')}>
          <div className="flex shrink-0 items-center border-b border-line px-2">
            <Tabs value={activeLeft} onValueChange={(v) => setLeftTab(v as LeftTab)} className="min-w-0 flex-1">
              <TabsList variant="line" className="h-11 max-w-full justify-start overflow-x-auto" aria-label="Lid bo'limlari">
                {leftTabs.map((t) => (
                  <TabsTrigger key={t.key} value={t.key} className="flex-none px-3 text-sm">
                    {t.label}
                    {t.count && <span className="text-faint tabular-nums">{t.count}</span>}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="w-10 shrink-0 px-0" aria-label="Boshqa bo'limlar">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onSelect={() => setLeftTab('contact')}>
                  <UserRound /> Kontakt: ism va raqamlar
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setLeftTab('stats')}>
                  <BarChart3 /> Statistika
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto max-md:pb-20">
            {activeLeft === 'main' && (
              <>
                <div className="px-4 pt-3 empty:hidden"><DuplicateWarning lead={l} /></div>
                <QuickInfo lead={l} onEditContact={() => setLeftTab('contact')} />
                <div className="mx-4 border-t border-line" />
                <CustomFieldsSection section="operator" lead={l} />
              </>
            )}
            {activeLeft === 'contact' && <ContactBlock lead={l} />}
            {activeLeft === 'office' && <CustomFieldsSection section="office" lead={l} />}
            {activeLeft === 'files' && <div className="p-4"><FilesCard leadId={l.id} /></div>}
            {activeLeft === 'stats' && <div className="p-4"><LeadStats lead={l} /></div>}
          </div>
        </div>
      </aside>

      {/* O'ng qism: tezkor bo'limlar, lenta va pastda yozish paneli */}
      <section className={cn('flex min-h-0 min-w-0 flex-1 flex-col', tab !== 'activity' && 'max-md:hidden')} aria-label="Faoliyat">
        <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-card-head px-4 py-2 md:px-6">
          {RAIL.map(({ key, label, icon: Icon }) => (
            <Button key={key} variant={panel === key ? 'secondary' : 'ghost'} size="sm" className="shrink-0" aria-pressed={panel === key}
              onClick={() => setPanel(panel === key ? null : key)} title={label} aria-label={label}>
              <Icon /> <span className="max-xl:hidden">{label}</span>
            </Button>
          ))}
          <div className="ml-auto hidden shrink-0 md:block"><CallButton lead={l} /></div>
        </div>
        <Feed leadId={l.id} onAddTask={() => openComposer('task')} focusTask={focusTask} />
        <Composer key={composerKey} leadId={l.id} initialTab={composerTab} focus={composerKey > 0} />
      </section>

      {/* Telefonda «Qo'ng'iroq» pastda qotirilgan (Faoliyatda pastda yozish paneli turadi) */}
      {tab === 'info' && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card-head p-3 md:hidden">
          <CallButton lead={l} block />
        </div>
      )}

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
