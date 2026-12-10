import { AlertTriangle, ArrowLeft, MoreHorizontal, Trash2, Building2, CalendarDays, Info, CheckSquare, MessageSquare, Phone, PhoneCall, ScrollText, Wallet, X, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { useCustomFields } from '../api/config'
import { useOriginate } from '../api/deals'
import { useDeleteLead, useLead, useMoveLead, usePipelines } from '../api/queries'
import { useAuth } from '../auth/AuthContext'
import { useConfirm } from '../components/confirmContext'
import type { Stage } from '../api/types'
import { MoveDialog } from '../components/MoveDialog'
import { needsDialog } from '../lib/stageRules'
import { ErrorBox, PageLoader } from '../components/ui'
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
        <button className="btn-ghost w-10 px-0" onClick={onClose} aria-label="Panelni yopish">
          <X size={18} />
        </button>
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
  const originate = useOriginate()
  const [dialogStage, setDialogStage] = useState<Stage | null>(null)
  const [dialogError, setDialogError] = useState<unknown>(null)
  const [composerTab, setComposerTab] = useState<'note' | 'task'>('note')
  const [composerKey, setComposerKey] = useState(0)
  const [panel, setPanel] = useState<PanelKey | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const remove = useDeleteLead()
  const navigate = useNavigate()
  const confirm = useConfirm()
  const isRop = useAuth().hasRole('rop')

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
    setMenuOpen(false)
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

  return (
    <div className="lead-scope min-h-full bg-card-feed text-text">
      {/* Sarlavha: eng ko'p ishlatiladigan amallar shu yerda */}
      <div className="sticky top-0 z-30 border-b border-line bg-card-head">
        <div className="flex flex-wrap items-center gap-2 px-4 py-2 md:px-6">
          <Link to="/leads" className="btn-ghost w-10 px-0" aria-label="Lidlar ro'yxatiga qaytish">
            <ArrowLeft size={18} />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{l.name || 'Nomsiz mijoz'}</div>
            <div className="text-xs text-muted">
              Lid #{l.id} {mainPhone && `· ${phone(mainPhone)}`}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {mainPhone && (
              <button
                className="btn-primary"
                title="onlinePBX orqali qo'ng'iroq: avval sizning telefoningiz jiringlaydi"
                aria-label="Qo'ng'iroq qilish"
                disabled={originate.isPending}
                onClick={() => originate.mutate({ lead: l.id })}
              >
                <Phone size={16} /> <span className="hidden sm:inline">{originate.isPending ? 'Ulanmoqda…' : "Qo'ng'iroq"}</span>
              </button>
            )}
            <button className="btn-outline" onClick={() => openComposer('task')} aria-label="Vazifa qo'yish">
              <CheckSquare size={16} /> <span className="hidden lg:inline">Vazifa</span>
            </button>
            <button className="btn-outline" onClick={() => openComposer('note')} aria-label="Izoh yozish">
              <MessageSquare size={16} /> <span className="hidden lg:inline">Izoh</span>
            </button>
            {isRop && (
              <div className="relative">
                <button className="btn-ghost w-10 px-0" aria-label="Boshqa amallar" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
                  <MoreHorizontal size={18} />
                </button>
                {menuOpen && (
                  <div role="menu" className="absolute right-0 top-11 z-40 w-52 rounded-lg border border-line bg-panel p-1 shadow-lg">
                    <button role="menuitem" className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-danger-text hover:bg-panel-2" onClick={removeLead}>
                      <Trash2 size={14} /> Lidni o'chirish
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        {/* Etaplar chizig'i — bir bosishda etapni almashtirish */}
        <div className="flex gap-1 overflow-x-auto px-4 pb-2 md:px-6">
          {stages.map((s) => {
            const current = s.id === l.stage.id
            return (
              <button
                key={s.id}
                onClick={() => changeStage(s.id)}
                disabled={move.isPending || (!current && !canReopen)}
                className={`h-11 shrink-0 rounded-lg px-2 text-xs md:h-8 font-medium transition ${
                  current ? 'bg-stage font-semibold text-on-stage shadow-[inset_0_-3px_0_var(--color-accent)]' : 'bg-panel-2 text-muted hover:bg-line hover:text-text'
                }`}
                aria-current={current ? 'step' : undefined}
                title={current ? 'Joriy etap' : canReopen ? `${s.name} etapiga o'tkazish` : 'Yopilgan lidni faqat ROP qayta ochadi'}
              >
                {s.name}
              </button>
            )
          })}
        </div>
        {remove.isError && <div className="px-4 pb-2 md:px-6"><ErrorBox error={remove.error} /></div>}
        {move.isError && !dialogStage && <div className="px-4 pb-2 md:px-6"><ErrorBox error={move.error} /></div>}
        {originate.isError && (
          <div className="flex items-center gap-2 px-4 pb-2 md:px-6">
            <div className="flex-1"><ErrorBox error={originate.error} /></div>
            {mainPhone && <a href={`tel:${mainPhone}`} className="btn-outline shrink-0">Telefondan</a>}
          </div>
        )}
        {originate.isSuccess && (
          <div className="mx-4 mb-2 rounded-lg bg-success/15 px-4 py-2 text-sm text-success-text md:mx-6">
            Qo'ng'iroq boshlandi: avval {originate.data.extension} ichki raqamingiz jiringlaydi, keyin {phone(originate.data.phone)} ga ulanadi.
          </div>
        )}
      </div>

      {/* Telefon: tugmalar qatori → yozish+lenta → maydonlar. Planshet: 2 ustun. Keng ekran: maydonlar | lenta | 72px tugmalar. */}
      <div className="grid items-start gap-4 p-4 [grid-template-areas:'rail''feed''contact'] md:grid-cols-[300px_minmax(0,1fr)] md:p-6 md:[grid-template-areas:'rail_rail''contact_feed'] xl:grid-cols-[320px_minmax(0,1fr)_72px] xl:[grid-template-areas:'contact_feed_rail']">
        <div className="space-y-4 [grid-area:contact]">
          <DuplicateWarning lead={l} />
          <ContactBlock lead={l} />
          <QuickInfo lead={l} />
          <CustomFieldsCard lead={l} />
          <FilesCard leadId={l.id} />
        </div>
        <div className="space-y-4 [grid-area:feed]">
          {!l.has_open_task && (
            <button
              className="flex w-full items-center gap-2 rounded-lg border border-warning/40 bg-warning/15 px-4 py-2 text-left text-sm text-warning-text hover:bg-warning/25"
              onClick={() => openComposer('task')}
            >
              <AlertTriangle size={16} /> Vazifa yo'q — keyingi qadamni belgilang
            </button>
          )}
          <div id="composer">
            <Composer key={composerKey} leadId={l.id} initialTab={composerTab} />
          </div>
          <div className="rounded-lg border border-line bg-card-feed p-4">
            <h3 className="mb-4 text-sm font-semibold">Voqealar lentasi</h3>
            <Feed leadId={l.id} />
          </div>
        </div>
        <nav className="flex gap-2 overflow-x-auto [grid-area:rail] xl:sticky xl:top-28 xl:flex-col" aria-label="Lid bo'limlari">
          {RAIL.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setPanel(panel === key ? null : key)}
              aria-pressed={panel === key}
              className={`flex h-11 shrink-0 items-center gap-2 rounded-lg border px-4 text-xs font-medium xl:h-16 xl:w-[72px] xl:flex-col xl:justify-center xl:gap-1 xl:px-0 ${
                panel === key ? 'border-accent bg-primary/15 text-primary-text' : 'border-line bg-panel text-muted hover:text-text'
              }`}
            >
              <Icon size={20} />
              {label}
            </button>
          ))}
        </nav>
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

      {dialogStage && (
        <MoveDialog lead={l} stage={dialogStage} initialError={dialogError} onClose={() => { setDialogStage(null); setDialogError(null) }} />
      )}
    </div>
  )
}
