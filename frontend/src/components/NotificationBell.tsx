import { Bell, CheckCheck, PhoneIncoming, Send, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useLiveCalls } from '../api/calls'
import { useNotifications, useReadAll, useReadNotification, useTelegramLink, useUnlinkTelegram, useUnreadCount } from '../api/notifications'
import type { Notification } from '../api/types'
import { dateTime, phone } from '../lib/format'
import { Empty, StageBadge } from './ui'
import { Button } from '@/components/ui/button'

function TelegramRow() {
  const link = useTelegramLink(true)
  const unlink = useUnlinkTelegram()
  if (!link.data) return null
  return link.data.connected ? (
    <div className="flex items-center justify-between gap-2 text-xs text-muted">
      <span className="inline-flex items-center gap-1"><Send size={12} className="text-primary-text" /> Telegram ulangan</span>
      <button className="text-danger-text hover:underline" onClick={() => unlink.mutate()} disabled={unlink.isPending}>Uzish</button>
    </div>
  ) : link.data.url ? (
    <a href={link.data.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary-text hover:underline">
      <Send size={12} /> Telegram'ga ulash — xabarlar botga ham keladi
    </a>
  ) : (
    <span className="text-xs text-muted">Telegram bot sozlanmagan</span>
  )
}

/** Tepadagi qo'ng'iroqcha: 30 soniyada yangilanadi; kiruvchi qo'ng'iroqda kartani ochishni taklif qiladi. */
export function NotificationBell({ placement = 'down' }: { placement?: 'down' | 'right' }) {
  const nav = useNavigate()
  const unread = useUnreadCount()
  const list = useNotifications()
  const read = useReadNotification()
  const readAll = useReadAll()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  function openItem(n: Notification) {
    if (!n.read_at) read.mutate(n.id)
    setOpen(false)
    if (n.lead) nav(`/leads/${n.lead}`)
  }

  const count = unread.data?.unread ?? 0
  const panelPos = placement === 'right' ? 'left-full top-0 ml-2' : 'right-0 top-full mt-2'

  return (
    <div className="relative" ref={box}>
      <Button variant="ghost" className="relative p-2" onClick={() => setOpen((v) => !v)} aria-label={`Bildirishnomalar: ${count}`}>
        <Bell size={18} />
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-danger-solid px-1 text-center text-xs leading-4 font-medium text-white ring-2 ring-bg">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </Button>
      {open && (
        <div className={`absolute z-50 w-[min(360px,calc(100vw-2rem))] rounded-lg border border-line bg-panel shadow-xl ${panelPos}`}>
          <div className="flex items-center justify-between border-b border-line px-4 py-2">
            <span className="text-sm font-semibold">Bildirishnomalar</span>
            {count > 0 && (
              <button className="inline-flex items-center gap-1 text-xs text-primary-text hover:underline" onClick={() => readAll.mutate()}>
                <CheckCheck size={14} /> Hammasini o'qildi
              </button>
            )}
          </div>
          <div className="max-h-96 divide-y divide-line overflow-y-auto">
            {list.data?.results.map((n) => (
              <button key={n.id} onClick={() => openItem(n)} className={`block w-full px-4 py-2 text-left text-sm hover:bg-panel-2 ${n.read_at ? '' : 'bg-accent-subtle/60'}`}>
                <div className="flex gap-2">
                  {!n.read_at && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" />}
                  <div className="min-w-0">
                    <div className={n.read_at ? 'text-muted' : 'font-medium'}>{n.title}</div>
                    {n.text && <div className="line-clamp-2 text-xs text-muted">{n.text}</div>}
                    <div className="text-xs text-muted">{dateTime(n.created_at)}</div>
                  </div>
                </div>
              </button>
            ))}
            {list.data && !list.data.results.length && <Empty>Bildirishnoma yo'q</Empty>}
          </div>
          <div className="border-t border-line px-4 py-2">
            <TelegramRow />
          </div>
        </div>
      )}
    </div>
  )
}

/** Kiruvchi qo'ng'iroq oynasi: menga kelayotgan qo'ng'iroq bo'lsa mijoz va etap, bir bosishda lid kartasi.
 * Qo'ng'iroq tugasa yoki karta ochiq bo'lsa oyna yo'qoladi. Layout'da bir marta qo'yiladi. */
export function IncomingCallWatcher() {
  const nav = useNavigate()
  const { pathname } = useLocation()
  const live = useLiveCalls()
  const [dismissed, setDismissed] = useState<Set<number>>(() => new Set())
  const call = live.data?.find((c) => !dismissed.has(c.id) && !(c.lead && pathname === `/leads/${c.lead}`))
  if (!call) return null
  const dismiss = () => setDismissed(new Set(dismissed).add(call.id))
  const ringing = call.status === 'ringing'

  return (
    <div
      className="fixed inset-x-4 top-4 z-[60] rounded-lg border border-success/25 bg-panel p-4 shadow-2xl sm:left-auto sm:w-80"
      role="alert"
      aria-live="assertive"
    >
      <div className="flex items-start gap-4">
        <div className={`flex size-10 shrink-0 items-center justify-center rounded-full bg-success/12 text-success-text ${ringing ? 'animate-pulse motion-reduce:animate-none' : ''}`}>
          <PhoneIncoming size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs text-muted">{ringing ? "Kiruvchi qo'ng'iroq" : 'Suhbat davom etmoqda'}</div>
          <div className="truncate font-semibold">{call.lead_name || phone(call.phone)}</div>
          <div className="text-xs text-muted tabular-nums">{phone(call.phone)}</div>
          {call.stage && <div className="mt-1"><StageBadge name={call.stage} color={call.stage_color} /></div>}
          {call.lead && (
            <Button className="mt-2 w-full" onClick={() => { dismiss(); nav(`/leads/${call.lead}`) }}>
              Lid kartasini ochish
            </Button>
          )}
        </div>
        <Button variant="ghost" className="size-10 shrink-0 p-0" onClick={dismiss} aria-label="Yopish"><X size={16} /></Button>
      </div>
    </div>
  )
}
