import { useQuery } from '@tanstack/react-query'
import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  Contact,
  FileSignature,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PhoneCall,
  Settings,
  Sun,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useMatch, useNavigate, useSearchParams } from 'react-router'
import { api } from '../api/client'
import { usePipelines, useTaskCounts } from '../api/queries'
import type { Paginated, Role } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { ROLE_LABELS } from '../lib/format'
import { useTheme } from '../lib/theme'
import { IncomingCallWatcher, NotificationBell } from './NotificationBell'
import { Avatar } from './ui'
import { GlobalSearch } from './GlobalSearch'
import { PipelineNav } from './PipelineNav'
import { Snow, SnowIntro } from './Snow'
import { toggleWinter, useWinter } from '../lib/winter'
import { currentPipeline, DEALS_LABEL, NAV_ITEM, NAV_OFF, NAV_ON } from '../lib/pipelines'
import { NewPipelineSheet } from '../pages/settings/NewPipelineSheet'
import { NewLeadDialog } from '../pages/leads/NewLeadDialog'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const SIDEBAR_KEY = 'uycrm.sidebar'

type BadgeKey = 'leads' | 'tasks' | 'payments'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  roles?: Role[]
  badge?: BadgeKey
  /** Telefonning pastki menyusidagi asosiy 4 band. */
  mobile?: boolean
}

type GroupKey = 'work' | 'sales' | 'analytics' | 'system'
const GROUPS: { key: GroupKey; label: string }[] = [
  { key: 'work', label: 'Ish' },
  { key: 'sales', label: 'Sotuv' },
  { key: 'analytics', label: 'Tahlil' },
  { key: 'system', label: 'Tizim' },
]

// TZ tartibi saqlanadi, 4 guruhga bo'lingan (15.12.2026, DESIGN.md §6).
// Chat menyuda ko'rsatilmaydi — API yo'q; /chat route qoladi (buyurtmachi, 15.12.2026).
// Shaxmatka vaqtincha menyudan yashirilgan; /realty route va lid kartasidagi bron/sotuv ishlaydi (buyurtmachi, 15.12.2026).
const NAV: (NavItem & { group: GroupKey })[] = [
  { to: '/', label: 'Ish stoli', icon: LayoutDashboard, mobile: true, group: 'work' },
  { to: '/leads', label: DEALS_LABEL, icon: Users, badge: 'leads', mobile: true, group: 'work' },
  { to: '/calendar', label: 'Uchrashuvlar', icon: CalendarDays, mobile: true, roles: ['office_manager', 'rop'], group: 'work' },
  { to: '/tasks', label: 'Vazifalar', icon: CheckSquare, badge: 'tasks', mobile: true, group: 'work' },
  { to: '/calls', label: "Qo'ng'iroqlar", icon: PhoneCall, group: 'work' },
  { to: '/clients', label: 'Mijozlar', icon: Contact, group: 'sales' },
  { to: '/contracts', label: 'Shartnomalar', icon: FileSignature, roles: ['office_manager', 'rop'], group: 'sales' },
  { to: '/payments', label: "To'lovlar", icon: Wallet, badge: 'payments', roles: ['office_manager', 'rop'], group: 'sales' },
  { to: '/reports', label: 'Hisobotlar', icon: BarChart3, roles: ['rop'], group: 'analytics' },
  { to: '/settings', label: 'Sozlamalar', icon: Settings, roles: ['rop'], group: 'system' },
]

const countOf = (d: unknown) => (d && typeof d === 'object' && 'count' in d ? Number(d.count) : 0)

/** Menyu belgilaridagi sonlar: yangi lidlar, muddati o'tgan vazifalar, tasdiq kutayotgan to'lovlar (ROP). */
function useBadges(isRop: boolean): Record<BadgeKey, number> {
  const opts = { refetchInterval: 60_000 }
  const leads = useQuery({
    queryKey: ['leads', 'badge-new'],
    queryFn: () => api<Paginated<unknown>>('/leads/', { query: { state: 'new' } }),
    ...opts,
  })
  // ROP — hamma xodimlarning muddati o'tgan vazifalari, boshqalar — o'ziniki.
  const tasks = useTaskCounts(isRop ? 'all' : undefined, opts.refetchInterval)
  const payments = useQuery({
    queryKey: ['payments', 'badge-pending'],
    queryFn: () => api<Paginated<unknown>>('/payments/', { query: { status: 'pending' } }),
    enabled: isRop,
    ...opts,
  })
  return { leads: countOf(leads.data), tasks: tasks.data?.overdue ?? 0, payments: countOf(payments.data) }
}

const BADGE_LABEL: Record<BadgeKey, string> = { leads: 'yangi', tasks: "muddati o'tgan", payments: 'tasdiq kutmoqda' }

/** Belgi rangi ma'nosiga qarab: muddati o'tgan — xavf, tasdiq kutmoqda — ogohlantirish, yangi — neytral. */
const BADGE_TONE: Record<BadgeKey, { pill: string; dot: string }> = {
  leads: { pill: 'bg-panel-2 text-muted ring-1 ring-line ring-inset', dot: 'bg-primary-text' },
  tasks: { pill: 'bg-danger/12 text-danger-text', dot: 'bg-danger' },
  payments: { pill: 'bg-warning/14 text-warning-text', dot: 'bg-warning' },
}

/** Yig'ilgan menyuda: ikonka burchagidagi nuqta, son `aria-label` da (12px dan kichik matn yo'q). */
function Dot({ n, k }: { n: number; k: BadgeKey }) {
  if (!n) return null
  return <span className={cn('absolute top-1.5 right-2 size-1.5 rounded-full', BADGE_TONE[k].dot)} aria-label={`${n} ta ${BADGE_LABEL[k]}`} />
}

function Badge({ n, k, className = '' }: { n: number; k: BadgeKey; className?: string }) {
  if (!n) return null
  return (
    <span
      className={cn('inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 text-xs font-medium tabular-nums', BADGE_TONE[k].pill, className)}
      aria-label={`${n} ta ${BADGE_LABEL[k]}`}
    >
      {n > 99 ? '99+' : n}
    </span>
  )
}

/** Profil menyusi: ism, rol, mavzu almashtirish, chiqish (sidebar pastidagi blok o'rniga). */
function ProfileMenu() {
  const { user, logout } = useAuth()
  const { theme, toggle } = useTheme()
  const winter = useWinter()
  if (!user) return null
  const name = user.full_name || user.username
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-9 gap-2 px-1.5" aria-label={`Profil: ${name}`}>
          <Avatar name={name} seed={user.id} size={28} />
          <span className="hidden max-w-32 truncate text-sm font-medium text-text lg:inline">{name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <div className="truncate text-sm font-medium text-text">{name}</div>
          <div className="text-xs text-muted">{user.role ? ROLE_LABELS[user.role] : ''}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={(e) => { e.preventDefault(); toggle() }}>
          {theme === 'dark' ? <Sun /> : <Moon />} {theme === 'dark' ? "Och rejim" : "To'q rejim"}
        </DropdownMenuItem>
        {winter.available && (
          <DropdownMenuCheckboxItem checked={winter.on} onCheckedChange={toggleWinter} onSelect={(e) => e.preventDefault()}>
            Qish kayfiyati
          </DropdownMenuCheckboxItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={logout}>
          <LogOut /> Chiqish
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Yuqori paneldagi mavzu almashtirgich (profil menyusida ham bor). */
function ThemeButton() {
  const { theme, toggle } = useTheme()
  const label = theme === 'dark' ? "Och rejimga o'tish" : "To'q rejimga o'tish"
  return (
    <Button variant="ghost" size="icon-sm" onClick={toggle} aria-label={label} title={label}>
      {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
    </Button>
  )
}

/** Global qidiruv: "/" yoki Ctrl/⌘+K (matn maydonida "/" ishlamaydi). */
function useSearchHotkey(open: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const typing = t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        open()
      } else if (e.key === '/' && !typing && !document.querySelector('[role="dialog"]')) {
        e.preventDefault()
        open()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

export function Layout() {
  const { hasRole } = useAuth()
  const winter = useWinter()
  const items = NAV.filter((i) => !i.roles || hasRole(...i.roles))
  const badges = useBadges(hasRole('rop'))
  const pipelines = usePipelines()
  const activePipelines = (pipelines.data ?? []).filter((p) => p.is_active)
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  // «+ Lid» ochiq turgan voronkaga qo'shadi; boshqa sahifalarda — birinchisiga.
  const pipeline = currentPipeline(pipelines.data, pathname === '/leads' ? Number(params.get('pipeline')) : undefined)
  const navigate = useNavigate()
  const [newPipeline, setNewPipeline] = useState(false)
  const [more, setMore] = useState(false)
  const [searching, setSearching] = useState(false)
  const [creating, setCreating] = useState(false)
  const openSearch = useCallback(() => setSearching(true), [])
  useSearchHotkey(openSearch)
  // Chap menyu yig'iladi (faqat ikonkalar); holati brauzerda saqlanadi.
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === 'collapsed')
  const toggleSidebar = () =>
    setCollapsed((c) => {
      localStorage.setItem(SIDEBAR_KEY, c ? 'open' : 'collapsed')
      return !c
    })
  // Telefonda lid kartasi to'liq ekranda: yuqori va pastki panel yashiriladi (kartaning o'z sarlavhasi bor).
  const fullScreen = !!useMatch('/leads/:id')
  const mobileMain = items.filter((i) => i.mobile)
  const mobileMore = items.filter((i) => !i.mobile)
  const moreActive = mobileMore.some((i) => pathname.startsWith(i.to))
  const moreBadge = mobileMore.reduce((a, i) => a + (i.badge ? badges[i.badge] : 0), 0)
  const grouped = GROUPS.map((g) => ({ ...g, items: items.filter((i) => i.group === g.key) })).filter((g) => g.items.length)
  const moreGrouped = GROUPS.map((g) => ({ ...g, items: mobileMore.filter((i) => i.group === g.key) })).filter((g) => g.items.length)

  return (
    <div className="flex h-full bg-bg md:bg-chrome" style={{ '--sidebar-w': collapsed ? '4rem' : '15rem' } as React.CSSProperties}>
      {/* Kompyuter: chap menyu (yig'iladi) */}
      <aside
        className={cn('relative hidden shrink-0 flex-col transition-[width] duration-200 ease-out md:flex', collapsed ? 'w-16' : 'w-60')}
      >
        {/* Bezak yozuvlar orqasida; aside'ga z-index berilmasin — voronkalar paneli ish maydoni ostida qoladi */}
        {winter.on && !winter.intro && <Snow preset="sidebar" className="absolute inset-0" />}
        <div className={cn('relative flex h-14 shrink-0 items-center gap-2', collapsed ? 'justify-center px-2' : 'pr-2 pl-4')}>
          {!collapsed && (
            <>
              <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.2)]" aria-hidden>U</div>
              <span className="truncate text-sm font-semibold tracking-tight">Uy CRM</span>
            </>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            className={cn('shrink-0', !collapsed && 'ml-auto')}
            onClick={toggleSidebar}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Menyuni ochish' : "Menyuni yig'ish"}
            title={collapsed ? 'Menyuni ochish' : "Menyuni yig'ish"}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </Button>
        </div>
        <nav className="relative flex-1 overflow-y-auto px-3 pt-1 pb-3" aria-label="Asosiy menyu">
          {grouped.map((g, gi) => (
            <div key={g.key} className={cn(gi > 0 && (collapsed ? 'mt-2 border-t border-line pt-2' : 'mt-5'))}>
              {!collapsed && <div className="px-2 pb-1.5 text-xs font-medium text-faint">{g.label}</div>}
              <ul className="space-y-0.5">
                {g.items.map(({ to, label, icon: Icon, badge }) => to === '/leads' && (hasRole('rop') || activePipelines.length > 1) ? (
                  <PipelineNav key={`${to}-${collapsed}`} label={label} icon={Icon} collapsed={collapsed} badge={badges.leads} onCreate={() => setNewPipeline(true)}
                    badgeNode={collapsed ? <Dot n={badges.leads} k="leads" /> : <Badge n={badges.leads} k="leads" />} />
                ) : (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={to === '/'}
                      title={collapsed ? label : undefined}
                      className={({ isActive }) => cn(NAV_ITEM, collapsed ? 'justify-center px-0' : 'px-2', isActive ? NAV_ON : NAV_OFF)}
                    >
                      <Icon size={18} strokeWidth={1.75} className="shrink-0 text-faint transition-colors group-hover/nav:text-muted group-aria-[current=page]/nav:text-primary-text" />
                      <span className={collapsed ? 'sr-only' : 'flex-1 truncate'}>{label}</span>
                      {badge && (collapsed ? <Dot n={badges[badge]} k={badge} /> : <Badge n={badges[badge]} k={badge} />)}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-bg md:my-2 md:mr-2 md:rounded-xl md:border md:border-line md:shadow-sm">
        {/* Kompyuter: yuqori panel — qidiruv, mavzu, bildirishnomalar, + Lid, profil */}
        <header className="hidden h-14 shrink-0 items-center gap-2 border-b border-line-soft px-4 md:flex lg:px-6">
          <button
            type="button"
            onClick={openSearch}
            className="flex h-8 w-full max-w-xs items-center gap-2 rounded-md border border-line bg-panel px-2.5 text-sm text-faint shadow-xs transition-colors duration-150 hover:border-input hover:text-muted focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none dark:bg-panel-2/50"
            aria-label="Qidiruv: lid yoki mijoz"
            aria-keyshortcuts="Control+K /"
          >
            <Search size={14} aria-hidden />
            <span className="flex-1 truncate text-left">Qidirish…</span>
            <kbd className="rounded border border-line bg-bg px-1.5 font-sans text-xs text-muted">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
          </button>
          <div className="ml-auto flex items-center gap-1">
            <ThemeButton />
            <NotificationBell />
            <div className="mx-1.5 h-5 w-px bg-line" aria-hidden />
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus /> Lid
            </Button>
            <ProfileMenu />
          </div>
        </header>
        {/* Telefon: yuqori panel */}
        <header className={cn(fullScreen ? 'hidden' : 'flex', 'h-14 shrink-0 items-center justify-between border-b border-line bg-panel pr-2 pl-4 md:hidden')}>
          <span className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            <span className="flex size-6 items-center justify-center rounded-md bg-primary text-xs text-white" aria-hidden>U</span>
            Uy CRM
          </span>
          <div className="flex items-center">
            <Button variant="ghost" size="icon" onClick={openSearch} aria-label="Qidiruv">
              <Search size={18} />
            </Button>
            <NotificationBell />
            <ProfileMenu />
          </div>
        </header>
        <main className={cn('relative min-h-0 flex-1 overflow-auto md:pb-0', !fullScreen && 'pb-16')}>
          <Outlet />
        </main>
      </div>

      {winter.on && winter.intro && <SnowIntro />}
      <IncomingCallWatcher />
      <GlobalSearch open={searching} onOpenChange={setSearching} />
      {newPipeline && (
        <NewPipelineSheet
          pipelines={activePipelines}
          onClose={() => setNewPipeline(false)}
          onCreated={(id) => navigate(`/leads?pipeline=${id}`)}
        />
      )}
      {creating && <NewLeadDialog pipeline={pipeline?.id} onClose={() => setCreating(false)} />}

      {/* Telefon: pastki menyu — 4 asosiy band + "Yana" */}
      <nav
        className={cn(fullScreen ? 'hidden' : 'flex', 'fixed inset-x-0 bottom-0 z-40 border-t border-line bg-panel md:hidden')}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Asosiy menyu"
      >
        {mobileMain.map(({ to, label, icon: Icon, badge }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn('relative flex h-14 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors', isActive ? 'text-primary-text' : 'text-faint')
            }
          >
            <Icon size={20} strokeWidth={1.75} />
            {label}
            {badge && <Badge n={badges[badge]} k={badge} className="absolute top-1 left-1/2 ml-2" />}
          </NavLink>
        ))}
        <button
          type="button"
          className={cn('relative flex h-14 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors', moreActive ? 'text-primary-text' : 'text-faint')}
          onClick={() => setMore(true)}
          aria-haspopup="dialog"
        >
          <Menu size={20} />
          Yana
          {moreBadge > 0 && <span className="absolute top-2 left-1/2 ml-2 h-2 w-2 rounded-full bg-primary-text" aria-label={`${moreBadge} ta yangi`} />}
        </button>
      </nav>

      {/* Telefon: "Yana" — pastdan chiqadigan varaq */}
      <Dialog open={more} onOpenChange={setMore}>
        <DialogContent
          className="top-auto bottom-0 left-0 max-w-none translate-x-0 translate-y-0 gap-2 rounded-t-xl rounded-b-none border-x-0 border-b-0 p-4 data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 sm:max-w-none"
          style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
          aria-describedby={undefined}
        >
          <DialogTitle className="text-base">Bo'limlar</DialogTitle>
          {moreGrouped.map((g) => (
            <div key={g.key}>
              <div className="px-3 pt-2 pb-1 text-xs font-medium text-muted">{g.label}</div>
              {g.items.map(({ to, label, icon: Icon, badge }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMore(false)}
                  className={({ isActive }) =>
                    cn('flex h-12 items-center gap-3 rounded-lg px-3 text-sm font-medium', isActive ? 'bg-accent-subtle text-primary-text' : 'hover:bg-panel-2')
                  }
                >
                  <Icon size={20} />
                  <span className="flex-1">{label}</span>
                  {badge && <Badge n={badges[badge]} k={badge} />}
                </NavLink>
              ))}
            </div>
          ))}
        </DialogContent>
      </Dialog>
    </div>
  )
}
