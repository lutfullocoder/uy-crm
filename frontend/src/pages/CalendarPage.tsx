import { ChevronLeft, ChevronRight, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useDaysOff, useMeetings, useSlots } from '../api/deals'
import { useOfficeManagers } from '../api/queries'
import type { Meeting } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { Empty, ErrorBox, PageHeader, Skeleton } from '../components/ui'
import { addDays, hhmm, MONTHS_FULL, parseYmd, todayYmd, WEEKDAYS_SHORT, weekStart, ymd } from '../lib/dates'
import { MeetingChip, MeetingDetail } from './calendar/MeetingCard'
import { ScheduleDialog } from './calendar/ScheduleDialog'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Card } from '@/components/ui/card'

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
  const title =
    days === 1 ? `${s.getDate()} ${MONTHS_FULL[s.getMonth()]}` : `${s.getDate()} ${MONTHS_FULL[s.getMonth()]} — ${e.getDate()} ${MONTHS_FULL[e.getMonth()]}`

  return (
    <div className="page-container">
      <PageHeader title="Uchrashuvlar">
        {isRop && (
          <Button variant="outline" onClick={() => setScheduleOpen(true)}>
            <Settings2 size={16} /> Ish jadvali
          </Button>
        )}
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-line bg-panel p-1">
          {(['day', 'week'] as const).map((v) => (
            <Button key={v} onClick={() => set({ view: v === 'week' ? undefined : v })} variant={view === v ? 'default' : 'ghost'} className="px-4 py-2">
              {v === 'day' ? 'Kun' : 'Hafta'}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <Button variant="outline" className="p-2" onClick={() => shift(-1)} aria-label="Oldingi"><ChevronLeft size={16} /></Button>
          <Button variant="outline" onClick={() => set({ date: undefined })}>Bugun</Button>
          <Button variant="outline" className="p-2" onClick={() => shift(1)} aria-label="Keyingi"><ChevronRight size={16} /></Button>
        </div>
        <span className="font-medium">{title}</span>
        <NativeSelect className="ml-auto w-auto" value={om} onChange={(ev) => set({ om: ev.target.value || (user?.role === 'office_manager' ? 'all' : undefined) })} aria-label="Ofis menejeri">
          <option value={user?.role === 'office_manager' ? 'all' : ''}>Barcha ofis menejerlari</option>
          {managers.data?.map((u) => (
            <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
          ))}
        </NativeSelect>
      </div>

      {meetings.isError && <ErrorBox error={meetings.error} onRetry={() => meetings.refetch()} />}
      {meetings.isPending ? (
        <Skeleton lines={5} />
      ) : view === 'week' ? (
        <div className="grid gap-2 md:grid-cols-7">
          {dates.map((d, i) => {
            const list = byDay(d)
            const free = (slots.data ?? []).filter((x) => x.date === d).reduce((n, x) => n + x.slots.filter((sl) => sl.is_free).length, 0)
            const dd = parseYmd(d)
            return (
              <Card key={d} className={`min-h-32 p-2 ${d === today ? 'ring-2 ring-primary/40' : ''} ${offSet.has(d) ? 'bg-panel-2' : ''}`}>
                <button className="mb-2 flex w-full items-baseline justify-between text-left" onClick={() => set({ view: 'day', date: d })}>
                  <span className="text-sm font-semibold">
                    {WEEKDAYS_SHORT[i]} <span className={d === today ? 'text-primary-text' : ''}>{dd.getDate()}</span>
                  </span>
                  <span className="text-xs text-muted">{offSet.has(d) ? 'dam olish' : free ? `${free} bo'sh` : ''}</span>
                </button>
                <div className="space-y-1">
                  {list.map((m) => (
                    <MeetingChip key={m.id} m={m} onClick={() => setSelected(m)} showOm={!omParam} />
                  ))}
                </div>
              </Card>
            )
          })}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]">
          {(slots.data ?? []).filter((x) => x.date === date).map((col) => {
            const list = byDay(date).filter((m) => m.office_manager?.id === col.office_manager.id)
            const items = [
              ...col.slots.filter((sl) => sl.is_free).map((sl) => ({ at: sl.starts_at, slot: sl, m: null as Meeting | null })),
              ...list.map((m) => ({ at: m.starts_at, slot: null, m })),
            ].sort((a, b) => a.at.localeCompare(b.at))
            return (
              <Card key={col.office_manager.id} className="p-4">
                <h3 className="mb-2 text-sm font-semibold">{col.office_manager.full_name}</h3>
                <div className="space-y-1">
                  {items.map((it) =>
                    it.m ? (
                      <MeetingChip key={`m${it.m.id}`} m={it.m} onClick={() => setSelected(it.m!)} />
                    ) : (
                      <div key={`s${it.at}`} className="rounded-lg border border-dashed border-line px-2 py-2 text-xs text-muted">
                        {hhmm(it.slot!.starts_at)}–{hhmm(it.slot!.ends_at)} · bo'sh
                      </div>
                    ),
                  )}
                  {!items.length && <Empty>{offSet.has(date) ? 'Dam olish kuni' : 'Ish vaqti yo‘q'}</Empty>}
                </div>
              </Card>
            )
          })}
          {slots.data && !slots.data.some((x) => x.date === date) && <Empty>Bu kunda ish jadvali yo'q</Empty>}
        </div>
      )}
      <p className="mt-4 text-xs text-muted">Yangi uchrashuv lid kartasidan belgilanadi («Uchrashuvlar» → «Belgilash»).</p>
      {selected && <MeetingDetail m={(meetings.data ?? []).find((m) => m.id === selected.id) ?? selected} onClose={() => setSelected(null)} />}
      {scheduleOpen && <ScheduleDialog onClose={() => setScheduleOpen(false)} initialOm={omParam ? Number(omParam) : undefined} />}
    </div>
  )
}
