import { ChevronLeft, ChevronRight, Info, Settings2 } from 'lucide-react'
import { SegmentedControl } from '@/components/ui/segmented'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useDaysOff, useMeetings, useSlots } from '../api/deals'
import { useOfficeManagers } from '../api/queries'
import type { Meeting } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { Avatar, Empty, ErrorBox, PageHeader, Skeleton } from '../components/ui'
import { addDays, hhmm, MONTHS_FULL, parseYmd, todayYmd, WEEKDAYS_SHORT, weekStart, ymd } from '../lib/dates'
import { MeetingChip, MeetingDetail } from './calendar/MeetingCard'
import { ScheduleDialog } from './calendar/ScheduleDialog'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export function CalendarPage() {
  const { user, hasRole } = useAuth()
  const isRop = hasRole('rop')
  const [sp, setSp] = useSearchParams()
  const view = sp.get('view') === 'day' ? 'day' : 'week'
  const today = todayYmd()
  const date = sp.get('date') || today
  const managers = useOfficeManagers()
  // Ofis menejeri sukut bo'yicha o'z kalendarini ko'radi.
  const om = sp.get('om') ?? (user?.role === 'office_manager' ? String(user.id) : '')
  const omParam = om && om !== 'all' ? om : undefined
  const [selected, setSelected] = useState<Meeting | null>(null)
  const [scheduleOpen, setScheduleOpen] = useState(false)

  const start = view === 'week' ? weekStart(parseYmd(date)) : parseYmd(date)
  const days = view === 'week' ? 7 : 1
  const dates = Array.from({ length: days }, (_, i) => ymd(addDays(start, i)))

  const meetings = useMeetings({ date_from: dates[0], date_to: dates[days - 1], office_manager: omParam })
  const slots = useSlots({ date: dates[0], days, office_manager: omParam })
  const daysOff = useDaysOff(omParam ? Number(omParam) : undefined)
  // Bitta menejer tanlangan bo'lsa uning dam olish kunlari kulrang.
  const offSet = new Set(omParam ? daysOff.data?.map((d) => d.date) : [])

  function set(patch: Record<string, string | undefined>) {
    const next = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setSp(next, { replace: true })
  }

  const shift = (n: number) => set({ date: ymd(addDays(parseYmd(date), n * days)) })
  const byDay = (d: string) =>
    (meetings.data ?? []).filter((m) => ymd(new Date(m.starts_at)) === d).sort((a, b) => a.starts_at.localeCompare(b.starts_at))

  const s = parseYmd(dates[0])
  const e = parseYmd(dates[days - 1])
  const sameMonth = s.getMonth() === e.getMonth()
  const title =
    days === 1
      ? `${s.getDate()} ${MONTHS_FULL[s.getMonth()]} ${s.getFullYear()}`
      : sameMonth
        ? `${s.getDate()}–${e.getDate()} ${MONTHS_FULL[e.getMonth()]} ${e.getFullYear()}`
        : `${s.getDate()} ${MONTHS_FULL[s.getMonth()]} – ${e.getDate()} ${MONTHS_FULL[e.getMonth()]} ${e.getFullYear()}`

  // Davr bo'yicha qisqa hisob (bekor qilinganlar sanalmaydi).
  const list = (meetings.data ?? []).filter((m) => m.status !== 'cancelled')
  const stat = {
    total: list.length,
    arrived: list.filter((m) => m.status === 'arrived').length,
    noShow: list.filter((m) => m.status === 'no_show').length,
  }
  const freeOn = (d: string) =>
    (slots.data ?? []).filter((x) => x.date === d).reduce((n, x) => n + x.slots.filter((sl) => sl.is_free).length, 0)

  return (
    <div className="page-container">
      <PageHeader
        title="Uchrashuvlar"
        description={
          meetings.data
            ? `${view === 'week' ? 'Bu davrda' : 'Shu kuni'}: ${stat.total} ta uchrashuv · keldi ${stat.arrived} · kelmadi ${stat.noShow}`
            : undefined
        }
      >
        {isRop && (
          <Button variant="outline" size="sm" onClick={() => setScheduleOpen(true)}>
            <Settings2 /> Ish jadvali
          </Button>
        )}
      </PageHeader>

      {/* Asboblar qatori: chapda sana navigatsiyasi, o'ngda ko'rinish va menejer */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" onClick={() => shift(-1)} aria-label="Oldingi"><ChevronLeft /></Button>
          <Button variant="outline" size="sm" onClick={() => set({ date: undefined })} disabled={dates.includes(today)}>Bugun</Button>
          <Button variant="outline" size="icon-sm" onClick={() => shift(1)} aria-label="Keyingi"><ChevronRight /></Button>
        </div>
        <h2 className="text-base font-semibold tracking-tight" aria-live="polite">{title}</h2>
        <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
          <NativeSelect className="min-w-0 flex-1 sm:w-auto sm:flex-none" value={om} onChange={(ev) => set({ om: ev.target.value || (user?.role === 'office_manager' ? 'all' : undefined) })} aria-label="Ofis menejeri">
            <option value={user?.role === 'office_manager' ? 'all' : ''}>Barcha ofis menejerlari</option>
            {managers.data?.map((u) => (
              <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
            ))}
          </NativeSelect>
          <SegmentedControl
            label="Ko'rinish"
            value={view}
            onChange={(v) => set({ view: v === 'week' ? undefined : v })}
            items={[{ value: 'day', label: 'Kun' }, { value: 'week', label: 'Hafta' }]}
          />
        </div>
      </div>

      {meetings.isError && <ErrorBox error={meetings.error} onRetry={() => meetings.refetch()} />}
      {meetings.isPending ? (
        <Skeleton lines={5} />
      ) : view === 'week' ? (
        /* Hafta: bitta karta, kunlar ingichka chiziq bilan ajratilgan */
        <Card className="grid gap-px overflow-hidden bg-line md:grid-cols-7">
          {dates.map((d, i) => {
            const dayList = byDay(d)
            const free = freeOn(d)
            const off = offSet.has(d)
            const isToday = d === today
            const dd = parseYmd(d)
            return (
              <section key={d} aria-label={`${WEEKDAYS_SHORT[i]} ${dd.getDate()}`} className={cn('flex min-h-24 flex-col bg-panel md:min-h-72', off && 'bg-panel-2/60')}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 px-3 pt-2.5 pb-2 text-left transition-colors hover:bg-panel-2/50 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none focus-visible:ring-inset"
                  onClick={() => set({ view: 'day', date: d })}
                  title="Kunni ochish"
                >
                  <span className="flex items-center gap-2">
                    <span className="text-xs font-medium text-muted">{WEEKDAYS_SHORT[i]}</span>
                    <span
                      className={cn(
                        'flex size-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums',
                        isToday ? 'bg-primary text-white' : 'text-text',
                      )}
                    >
                      {dd.getDate()}
                    </span>
                  </span>
                  {dayList.some((m) => m.status !== 'cancelled') && (
                    <span className="text-xs text-muted tabular-nums">{dayList.filter((m) => m.status !== 'cancelled').length}</span>
                  )}
                </button>
                <div className="flex-1 space-y-1.5 px-2 pb-2">
                  {dayList.map((m) => (
                    <MeetingChip key={m.id} m={m} onClick={() => setSelected(m)} showOm={!omParam} compact />
                  ))}
                </div>
                <div className="px-3 pb-2.5 text-xs text-muted">
                  {off ? 'Dam olish' : free ? `${free} ta bo'sh vaqt` : dayList.length ? '' : <span className="text-faint">—</span>}
                </div>
              </section>
            )
          })}
        </Card>
      ) : (
        /* Kun: har ofis menejeri — alohida ustun, vaqt tartibida uchrashuv va bo'sh vaqtlar */
        <div className="grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(260px,1fr))]">
          {(slots.data ?? []).filter((x) => x.date === date).map((col) => {
            const dayList = byDay(date).filter((m) => m.office_manager?.id === col.office_manager.id)
            const freeSlots = col.slots.filter((sl) => sl.is_free)
            const items = [
              ...freeSlots.map((sl) => ({ at: sl.starts_at, slot: sl, m: null as Meeting | null })),
              ...dayList.map((m) => ({ at: m.starts_at, slot: null, m })),
            ].sort((a, b) => a.at.localeCompare(b.at))
            return (
              <Card key={col.office_manager.id} className="overflow-hidden">
                <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
                  <Avatar name={col.office_manager.full_name} seed={col.office_manager.id} size={28} />
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-medium">{col.office_manager.full_name}</h3>
                    <p className="text-xs text-muted tabular-nums">{dayList.filter((m) => m.status !== 'cancelled').length} ta uchrashuv · {freeSlots.length} ta bo'sh</p>
                  </div>
                </div>
                <ol className="divide-y divide-line-soft">
                  {items.map((it) => (
                    <li key={it.m ? `m${it.m.id}` : `s${it.at}`} className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-start gap-2 px-3 py-2">
                      <span className="pt-1.5 text-xs text-muted tabular-nums">{hhmm(it.at)}</span>
                      {it.m ? (
                        <MeetingChip m={it.m} onClick={() => setSelected(it.m!)} />
                      ) : (
                        <div className="rounded-md border border-dashed border-line px-2 py-1.5 text-xs text-muted">
                          Bo'sh · {hhmm(it.slot!.starts_at)}–{hhmm(it.slot!.ends_at)}
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
                {!items.length && <Empty>{offSet.has(date) ? 'Dam olish kuni' : 'Ish vaqti yo‘q'}</Empty>}
              </Card>
            )
          })}
          {slots.data && !slots.data.some((x) => x.date === date) && (
            <Card className="md:col-span-full"><Empty hint={isRop ? '«Ish jadvali» tugmasi orqali qo\'shing.' : undefined}>Bu kunda ish jadvali yo'q</Empty></Card>
          )}
        </div>
      )}
      <p className="mt-4 flex items-center gap-2 text-xs text-muted">
        <Info size={14} className="shrink-0" aria-hidden />
        Yangi uchrashuv lid kartasidan belgilanadi («Uchrashuvlar» → «Belgilash»).
      </p>
      {selected && <MeetingDetail m={(meetings.data ?? []).find((m) => m.id === selected.id) ?? selected} onClose={() => setSelected(null)} />}
      {scheduleOpen && <ScheduleDialog onClose={() => setScheduleOpen(false)} initialOm={omParam ? Number(omParam) : undefined} />}
    </div>
  )
}
