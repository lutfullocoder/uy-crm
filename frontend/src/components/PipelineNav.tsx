import { Check, ChevronRight, Plus, Settings2, type LucideIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { usePipelineCounts, usePipelines } from '../api/queries'
import { useAuth } from '../auth/AuthContext'
import { ALL_PIPELINES, currentPipeline, NAV_ITEM, NAV_OFF, NAV_ON } from '../lib/pipelines'
import { Button } from '@/components/ui/button'
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

const LAST_KEY = 'uycrm.nav.pipeline'
const PANEL_ID = 'nav-pipelines'
const ROW =
  'flex h-9 items-center gap-2 rounded-md px-2 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none focus-visible:ring-inset pointer-coarse:h-11'
const short = (n: number) => (n > 999 ? '999+' : n)

/** Voronkalar menyusi ichi: nom, ochiq lidlar soni, belgi; ROP'ga qo'shish va sozlash.
 *  Sdelkalar sahifasi sarlavhasidagi almashtirgich uchun (telefonda voronka shu yerdan tanlanadi). */
export function PipelineMenuItems({ current, onSelect, onCreate }: { current?: number; onSelect: (id: number) => void; onCreate: () => void }) {
  const { hasRole } = useAuth()
  const pipelines = (usePipelines().data ?? []).filter((p) => p.is_active)
  const counts = usePipelineCounts().data
  return (
    <>
      <DropdownMenuLabel className="text-xs font-medium text-muted">Voronkalar</DropdownMenuLabel>
      <div className="max-h-72 overflow-y-auto">
        {pipelines.map((p) => {
          const n = counts?.get(p.id)
          return (
            <DropdownMenuItem key={p.id} className="max-md:min-h-11" onSelect={() => onSelect(p.id)}>
              <span className="min-w-0 flex-1 truncate" title={p.name}>{p.name}</span>
              {n !== undefined && <><span className="text-xs text-muted tabular-nums" aria-hidden>{short(n)}</span><span className="sr-only">, {n} ta ochiq lid</span></>}
              <Check className={cn('text-primary-text', p.id !== current && 'invisible')} aria-hidden />
              {p.id === current && <span className="sr-only">, ochiq turibdi</span>}
            </DropdownMenuItem>
          )
        })}
      </div>
      {hasRole('rop') && (
        <>
          {pipelines.length > 0 && <DropdownMenuSeparator />}
          <DropdownMenuItem className="max-md:min-h-11" onSelect={onCreate}><Plus /> Voronka qo'shish</DropdownMenuItem>
          <DropdownMenuItem className="max-md:min-h-11" asChild>
            <Link to="/settings?tab=stages"><Settings2 /> Voronkalarni sozlash</Link>
          </DropdownMenuItem>
        </>
      )}
    </>
  )
}

/** Chap menyudagi «Sdelkalar» bandi: voronkalar menyu yonidagi panelda ochiladi (DESIGN.md §6 «Voronkalar paneli»).
 *  Radix emas: panel hover'da ham ochiladi va fokusni tortib olmasligi kerak. */
export function PipelineNav({ label, icon: Icon, collapsed, badge, badgeNode, onCreate }: {
  label: string
  icon: LucideIcon
  collapsed: boolean
  badge: number
  badgeNode: ReactNode
  onCreate: () => void
}) {
  const isRop = useAuth().hasRole('rop')
  const query = usePipelines()
  const pipelines = (query.data ?? []).filter((p) => p.is_active)
  const counts = usePipelineCounts().data
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const [open, setOpen] = useState(false)
  const [top, setTop] = useState(8)
  const itemRef = useRef<HTMLLIElement>(null)
  const linkRef = useRef<HTMLAnchorElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const currentRef = useRef<HTMLAnchorElement>(null)
  const timer = useRef<number>(undefined)
  const pointer = useRef('')

  const onList = pathname === '/leads'
  const inSection = onList || pathname.startsWith('/leads/')
  const current = onList && params.get('pipeline') !== ALL_PIPELINES ? currentPipeline(query.data, Number(params.get('pipeline')))?.id : undefined
  // Voronka almashganda filtrlar tozalanadi, faqat ko'rinish (kanban/ro'yxat) qoladi.
  const hrefOf = (id?: number) => {
    const next = new URLSearchParams()
    if (id && id !== pipelines[0]?.id) next.set('pipeline', String(id))
    if (onList && params.get('view')) next.set('view', params.get('view')!)
    const s = next.toString()
    return s ? `/leads?${s}` : '/leads'
  }
  // Boshqa sahifadan kirilganda oxirgi ochilgan voronkaga qaytadi.
  const last = pipelines.find((p) => p.id === Number(localStorage.getItem(LAST_KEY)))?.id

  useEffect(() => {
    if (current) localStorage.setItem(LAST_KEY, String(current))
  }, [current])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  // Panel band to'g'risidan ochiladi, balandligi — tarkibiga qarab (sig'masa ro'yxat ichida scroll).
  useLayoutEffect(() => {
    if (open && linkRef.current) setTop(linkRef.current.getBoundingClientRect().top)
  }, [open])
  useEffect(() => {
    if (!open) return
    currentRef.current?.scrollIntoView({ block: 'nearest' })
    const onDown = (e: PointerEvent) => {
      if (!itemRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[role=dialog],[role=alertdialog]')) return
      if (panelRef.current?.contains(document.activeElement)) linkRef.current?.focus()
      setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const close = () => {
    window.clearTimeout(timer.current)
    setOpen(false)
  }
  // Hover — faqat sichqonchada; panelga o'tib olish uchun yopilish kechikadi.
  const hover = (e: ReactPointerEvent, on: boolean) => {
    if (e.pointerType !== 'mouse') return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      if (on || !panelRef.current?.contains(document.activeElement)) setOpen(on)
    }, on ? 150 : 300)
  }
  // Bosish: boshqa sahifadan — o'tadi va panelni ochadi; /leads ning o'zida — faqat panel (filtrlar saqlanadi).
  const onClick = (e: ReactMouseEvent) => {
    const mouse = e.detail > 0 && pointer.current === 'mouse'
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    window.clearTimeout(timer.current)
    if (onList) e.preventDefault()
    setOpen((o) => (onList && !mouse ? !o : true))
  }

  return (
    <li
      ref={itemRef}
      onPointerEnter={(e) => hover(e, true)}
      onPointerLeave={(e) => hover(e, false)}
      onBlur={(e) => {
        if (e.relatedTarget && !itemRef.current?.contains(e.relatedTarget as Node)) close()
      }}
    >
      <Link
        ref={linkRef}
        to={hrefOf(last)}
        onPointerDown={(e) => { pointer.current = e.pointerType }}
        onClick={onClick}
        aria-expanded={open}
        aria-controls={PANEL_ID}
        aria-current={inSection ? 'true' : undefined}
        aria-label={badge ? `${label}, ${badge} ta yangi` : label}
        className={cn(NAV_ITEM, collapsed ? 'justify-center' : 'px-2', inSection ? NAV_ON : open ? 'bg-panel-2/70 text-text' : NAV_OFF)}
      >
        <Icon size={18} strokeWidth={1.75} className={cn('shrink-0 transition-colors', inSection ? 'text-primary-text' : 'text-faint group-hover/nav:text-muted')} />
        {!collapsed && <span className="flex-1 truncate">{label}</span>}
        {badgeNode}
        {!collapsed && <ChevronRight size={16} className="shrink-0 text-faint" aria-hidden />}
      </Link>
      <div
        id={PANEL_ID}
        ref={panelRef}
        hidden={!open}
        style={{ top, maxHeight: `calc(100dvh - ${top}px - 0.5rem)` }}
        className={cn(
          'fixed left-(--sidebar-w) z-40 w-64 flex-col overflow-hidden rounded-xl border border-line bg-elevated shadow-lg',
          open && 'flex animate-in duration-150 ease-out fade-in-0 slide-in-from-left-1 motion-reduce:animate-none',
        )}
      >
        <div className="flex h-11 shrink-0 items-center border-b border-line-soft px-4 text-sm font-semibold">{label}</div>
        <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          {query.isPending && (
            <div className="skeleton-delay space-y-0.5" aria-hidden>
              {['w-3/4', 'w-1/2', 'w-2/3'].map((w) => (
                <div key={w} className="flex h-9 items-center px-2"><div className={cn('h-3 rounded bg-panel-2', w)} /></div>
              ))}
            </div>
          )}
          {query.isError && (
            <div className="space-y-2 px-2 py-1.5 text-sm text-muted">
              <p>Voronkalar yuklanmadi</p>
              <Button variant="ghost" size="sm" onClick={() => query.refetch()}>Qayta urinish</Button>
            </div>
          )}
          {query.isSuccess && !pipelines.length && <p className="px-2 py-1.5 text-sm text-muted">Hali voronka yo'q</p>}
          {pipelines.length > 0 && (
            <ul aria-label="Voronkalar" className="space-y-0.5">
              {pipelines.map((p) => {
                const on = p.id === current
                const n = counts?.get(p.id)
                return (
                  <li key={p.id}>
                    <Link
                      ref={on ? currentRef : undefined}
                      to={hrefOf(p.id)}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey) return
                        if (on) e.preventDefault()
                        close()
                      }}
                      aria-current={on ? 'page' : undefined}
                      title={n === undefined ? p.name : `${p.name} — ${n} ta ochiq lid`}
                      className={cn(ROW, on ? 'bg-accent-subtle font-medium text-primary-text' : 'hover:bg-panel-2')}
                    >
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      {n !== undefined && <><span className="text-xs font-normal text-muted tabular-nums" aria-hidden>{short(n)}</span><span className="sr-only">, {n} ta ochiq lid</span></>}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        {isRop && (
          <div className="shrink-0 space-y-0.5 border-t border-line-soft p-2">
            <button type="button" className={cn(ROW, 'w-full text-muted hover:bg-panel-2 hover:text-text')} onClick={() => { close(); onCreate() }}>
              <Plus size={16} className="shrink-0" aria-hidden /> Voronka qo'shish
            </button>
            <Link to="/settings?tab=stages" onClick={close} className={cn(ROW, 'text-muted hover:bg-panel-2 hover:text-text')}>
              <Settings2 size={16} className="shrink-0" aria-hidden /> Voronkalarni sozlash
            </Link>
          </div>
        )}
      </div>
    </li>
  )
}
