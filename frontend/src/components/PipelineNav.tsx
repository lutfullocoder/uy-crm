import { Check, ChevronDown, Plus, Settings2, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { usePipelineCounts, usePipelines } from '../api/queries'
import { useAuth } from '../auth/AuthContext'
import { currentPipeline, NAV_ITEM, NAV_OFF, NAV_ON } from '../lib/pipelines'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

const OPEN_KEY = 'uycrm.nav.pipelines'
const LIST_ID = 'nav-pipelines'
const short = (n: number) => (n > 999 ? '999+' : n)

/** Voronkalar menyusi ichi: nom, ochiq lidlar soni, belgi; ROP'ga qo'shish va sozlash.
 *  Yig'ilgan chap menyu va Sdelkalar sahifasi sarlavhasida bir xil. */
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

/** Chap menyudagi «Sdelkalar» bandi va uning ostidagi voronkalar (DESIGN.md §6). */
export function PipelineNav({ label, icon: Icon, collapsed, badge, badgeNode, onCreate }: {
  label: string
  icon: LucideIcon
  collapsed: boolean
  badge: number
  badgeNode: ReactNode
  onCreate: () => void
}) {
  const { hasRole } = useAuth()
  const isRop = hasRole('rop')
  const query = usePipelines()
  const pipelines = (query.data ?? []).filter((p) => p.is_active)
  const counts = usePipelineCounts().data
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [open, setOpen] = useState(() => localStorage.getItem(OPEN_KEY) !== 'closed')
  const onList = pathname === '/leads'
  const inSection = onList || pathname.startsWith('/leads/')
  const current = onList ? currentPipeline(query.data, Number(params.get('pipeline')))?.id : undefined
  // Voronka almashganda filtrlar tozalanadi, faqat ko'rinish (kanban/ro'yxat) qoladi.
  const hrefOf = (id: number) => {
    const next = new URLSearchParams()
    if (id !== pipelines[0]?.id) next.set('pipeline', String(id))
    if (onList && params.get('view')) next.set('view', params.get('view')!)
    const s = next.toString()
    return s ? `/leads?${s}` : '/leads'
  }

  const currentRef = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    if (open) currentRef.current?.scrollIntoView({ block: 'nearest' })
  }, [current, open])

  if (collapsed) {
    return (
      <li>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title={label}
              aria-label={badge ? `${label}, ${badge} ta yangi` : label}
              className={cn(NAV_ITEM, 'w-full justify-center data-[state=open]:bg-panel-2/70', inSection ? NAV_ON : NAV_OFF)}
            >
              <Icon size={18} strokeWidth={1.75} className={cn('shrink-0 transition-colors', inSection ? 'text-primary-text' : 'text-faint group-hover/nav:text-muted')} />
              {badgeNode}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="start" className="w-64">
            <PipelineMenuItems current={current} onSelect={(id) => navigate(hrefOf(id))} onCreate={onCreate} />
          </DropdownMenuContent>
        </DropdownMenu>
      </li>
    )
  }

  // Plita doim bitta: joriy voronka ko'rinib tursa unda, aks holda ota-bandda.
  const childOn = open && current !== undefined && pipelines.some((p) => p.id === current)
  const toggle = () => {
    localStorage.setItem(OPEN_KEY, open ? 'closed' : 'open')
    setOpen(!open)
  }

  return (
    <li>
      <div className="relative">
        <Link
          to="/leads"
          aria-current={childOn ? 'true' : onList ? 'page' : inSection ? 'true' : undefined}
          className={cn(NAV_ITEM, 'pr-9 pl-2', childOn ? 'font-medium text-text hover:bg-panel-2/70 dark:hover:bg-panel-2/60' : inSection ? NAV_ON : NAV_OFF)}
        >
          <Icon size={18} strokeWidth={1.75} className={cn('shrink-0 transition-colors', inSection ? 'text-primary-text' : 'text-faint group-hover/nav:text-muted')} />
          <span className="flex-1 truncate">{label}</span>
          {badgeNode}
        </Link>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={LIST_ID}
          aria-label="Voronkalar ro'yxati"
          className="absolute top-0.5 right-0.5 flex size-7 items-center justify-center rounded-md text-muted transition-colors hover:text-text focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none"
        >
          <ChevronDown size={16} className={cn('transition-transform duration-150', !open && '-rotate-90')} aria-hidden />
        </button>
      </div>
      <div id={LIST_ID} hidden={!open} className="mt-0.5 space-y-0.5">
        {query.isPending && isRop && (
          <div className="skeleton-delay space-y-0.5" aria-hidden>
            <div className="flex h-8 items-center pr-2 pl-9"><div className="h-3 w-full rounded bg-panel-2" /></div>
            <div className="flex h-8 items-center pr-2 pl-9"><div className="h-3 w-2/3 rounded bg-panel-2" /></div>
          </div>
        )}
        {pipelines.length > 0 && (
          <ul aria-label="Voronkalar" className="relative max-h-72 space-y-0.5 overflow-y-auto">
            {pipelines.map((p) => {
              const on = p.id === current
              const n = counts?.get(p.id)
              return (
                <li key={p.id}>
                  <Link
                    ref={on ? currentRef : undefined}
                    to={hrefOf(p.id)}
                    aria-current={on ? 'page' : undefined}
                    title={n === undefined ? p.name : `${p.name} — ${n} ta ochiq lid`}
                    className={cn(
                      'flex h-8 items-center gap-2 rounded-md pr-2 pl-9 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none focus-visible:ring-inset',
                      on ? NAV_ON : NAV_OFF,
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    {n !== undefined && <><span className="text-xs font-normal text-muted tabular-nums" aria-hidden>{short(n)}</span><span className="sr-only">, {n} ta ochiq lid</span></>}
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        {isRop && !query.isPending && !query.isError && (
          <button
            type="button"
            onClick={onCreate}
            className="flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-sm text-muted transition-colors hover:bg-panel-2/70 hover:text-text focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none"
          >
            <Plus size={18} strokeWidth={1.75} className="shrink-0 text-faint" aria-hidden /> Voronka qo'shish
          </button>
        )}
      </div>
    </li>
  )
}
