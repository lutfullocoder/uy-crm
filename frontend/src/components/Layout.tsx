import { useQuery } from '@tanstack/react-query'
import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  Contact,
  FileSignature,
  Grid3x3,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Settings,
  Sun,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useLocation, useMatch } from 'react-router'
import { api } from '../api/client'
import { useTaskCounts } from '../api/queries'
import type { Paginated, Role } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { ROLE_LABELS } from '../lib/format'
import { useTheme } from '../lib/theme'
import { IncomingCallWatcher, NotificationBell } from './NotificationBell'
import { Avatar, Modal } from './ui'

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

// TZ tartibi: Ish stoli · Lidlar · Uchrashuvlar · Vazifalar · Mijozlar · Shaxmatka · Hisobotlar · Chat · Sozlamalar.
// Shartnomalar va To'lovlar Shaxmatka bilan Hisobotlar orasida (DESIGN.md §6).
const NAV: NavItem[] = [
  { to: '/', label: 'Ish stoli', icon: LayoutDashboard, mobile: true },
  { to: '/leads', label: 'Lidlar', icon: Users, badge: 'leads', mobile: true },
  { to: '/calendar', label: 'Uchrashuvlar', icon: CalendarDays, mobile: true, roles: ['office_manager', 'rop'] },
  { to: '/tasks', label: 'Vazifalar', icon: CheckSquare, badge: 'tasks', mobile: true },
  { to: '/clients', label: 'Mijozlar', icon: Contact },
  { to: '/realty', label: 'Shaxmatka', icon: Grid3x3 },
  { to: '/contracts', label: 'Shartnomalar', icon: FileSignature, roles: ['office_manager', 'rop'] },
  { to: '/payments', label: "To'lovlar", icon: Wallet, badge: 'payments', roles: ['office_manager', 'rop'] },
  { to: '/reports', label: 'Hisobotlar', icon: BarChart3, roles: ['rop'] },
  { to: '/chat', label: 'Chat', icon: MessageCircle },
  { to: '/settings', label: 'Sozlamalar', icon: Settings, roles: ['rop'] },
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
  const tasks = useTaskCounts()
  // ROP uchun — hamma xodimlarning muddati o'tgan vazifalari (counts faqat shaxsiy, BACKEND_TODO 4).
  const allOverdue = useQuery({
    queryKey: ['tasks', 'badge-overdue-all'],
    queryFn: () => api<Paginated<unknown>>('/tasks/', { query: { bucket: 'overdue', responsible: 'all' } }),
    enabled: isRop,
    ...opts,
  })
  const payments = useQuery({
    queryKey: ['payments', 'badge-pending'],
    queryFn: () => api<Paginated<unknown>>('/payments/', { query: { status: 'pending' } }),
    enabled: isRop,
    ...opts,
  })
  return { leads: countOf(leads.data), tasks: isRop ? countOf(allOverdue.data) : (tasks.data?.overdue ?? 0), payments: countOf(payments.data) }
}

const BADGE_LABEL: Record<BadgeKey, string> = { leads: 'yangi', tasks: "muddati o'tgan", payments: 'tasdiq kutmoqda' }

function Badge({ n, k, className = '' }: { n: number; k: BadgeKey; className?: string }) {
  if (!n) return null
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger-solid px-1 text-xs font-semibold text-white tabular-nums ${className}`}
      aria-label={`${n} ta ${BADGE_LABEL[k]}`}
    >
      {n > 99 ? '99+' : n}
    </span>
  )
}

function ThemeButton() {
  const { theme, toggle } = useTheme()
  const label = theme === 'dark' ? "Och rejimga o'tish" : "To'q rejimga o'tish"
  return (
    <button className="btn-ghost w-10 px-0" onClick={toggle} aria-label={label} title={label}>
      {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  )
}

export function Layout() {
  const { user, logout, hasRole } = useAuth()
  const items = NAV.filter((i) => !i.roles || hasRole(...i.roles))
  const badges = useBadges(hasRole('rop'))
  const [more, setMore] = useState(false)
  const { pathname } = useLocation()
  // Telefonda lid kartasi to'liq ekranda: yuqori va pastki panel yashiriladi (kartaning o'z sarlavhasi bor).
  const fullScreen = !!useMatch('/leads/:id')
  const mobileMain = items.filter((i) => i.mobile)
  const mobileMore = items.filter((i) => !i.mobile)
  const moreActive = mobileMore.some((i) => pathname.startsWith(i.to))
  const moreBadge = mobileMore.reduce((a, i) => a + (i.badge ? badges[i.badge] : 0), 0)

  return (
    <div className="flex h-full">
      {/* Kompyuter: chap menyu */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-line bg-panel md:flex">
        <div className="flex h-14 items-center gap-2 px-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-white">U</div>
          <span className="font-semibold">Uy CRM</span>
          <div className="ml-auto">
            <NotificationBell placement="right" />
          </div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-2" aria-label="Asosiy menyu">
          {items.map(({ to, label, icon: Icon, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `relative flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium transition focus-visible:ring-2 focus-visible:ring-primary-text focus-visible:outline-none ${
                  isActive
                    ? 'bg-primary/15 text-primary-text before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-accent'
                    : 'text-muted hover:bg-panel-2 hover:text-text'
                }`
              }
            >
              <Icon size={20} />
              <span className="flex-1">{label}</span>
              {badge && <Badge n={badges[badge]} k={badge} />}
            </NavLink>
          ))}
        </nav>
        {user && (
          <div className="flex items-center gap-2 border-t border-line p-4">
            <Avatar name={user.full_name || user.username} seed={user.id} size={32} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{user.full_name || user.username}</div>
              <div className="text-xs text-muted">{user.role ? ROLE_LABELS[user.role] : ''}</div>
            </div>
            <ThemeButton />
            <button className="btn-ghost w-10 px-0" onClick={logout} title="Chiqish" aria-label="Chiqish">
              <LogOut size={18} />
            </button>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Telefon: yuqori panel */}
        <header className={`${fullScreen ? 'hidden' : 'flex'} h-12 shrink-0 items-center justify-between border-b border-line bg-panel px-4 md:hidden`}>
          <span className="font-semibold">Uy CRM</span>
          <div className="flex items-center gap-1">
            <NotificationBell />
            <ThemeButton />
          </div>
        </header>
        <main className={`min-h-0 flex-1 overflow-auto ${fullScreen ? '' : 'pb-16'} md:pb-0`}>
          <Outlet />
        </main>
      </div>

      <IncomingCallWatcher />
      {/* Telefon: pastki menyu — 4 asosiy band + "Yana" */}
      <nav
        className={`${fullScreen ? 'hidden' : 'flex'} fixed inset-x-0 bottom-0 z-40 border-t border-line bg-panel md:hidden`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Asosiy menyu"
      >
        {mobileMain.map(({ to, label, icon: Icon, badge }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `relative flex h-14 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium ${isActive ? 'text-primary-text' : 'text-muted'}`
            }
          >
            <Icon size={20} />
            {label}
            {badge && <Badge n={badges[badge]} k={badge} className="absolute top-1 left-1/2 ml-2" />}
          </NavLink>
        ))}
        <button
          className={`relative flex h-14 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium ${moreActive ? 'text-primary-text' : 'text-muted'}`}
          onClick={() => setMore(true)}
        >
          <Menu size={20} />
          Yana
          {moreBadge > 0 && <span className="absolute top-2 left-1/2 ml-2 h-2 w-2 rounded-full bg-danger" aria-hidden />}
        </button>
      </nav>
      {more && (
        <Modal title="Bo'limlar" onClose={() => setMore(false)}>
          <div className="space-y-1">
            {mobileMore.map(({ to, label, icon: Icon, badge }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMore(false)}
                className={({ isActive }) =>
                  `flex h-12 items-center gap-4 rounded-lg px-4 text-sm font-medium ${isActive ? 'bg-primary/15 text-primary-text' : 'hover:bg-panel-2'}`
                }
              >
                <Icon size={20} />
                <span className="flex-1">{label}</span>
                {badge && <Badge n={badges[badge]} k={badge} />}
              </NavLink>
            ))}
            {user && (
              <button className="flex h-12 w-full items-center gap-4 rounded-lg px-4 text-sm font-medium text-danger-text hover:bg-panel-2" onClick={logout}>
                <LogOut size={20} /> Chiqish
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
