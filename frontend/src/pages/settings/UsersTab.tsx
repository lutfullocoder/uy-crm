import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Send, Shuffle, UserX, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { api } from '../../api/client'
import type { DistributionStatus, Paginated, Role, User } from '../../api/types'
import { Avatar, Empty, ErrorBox, Modal, Skeleton } from '../../components/ui'
import { dateTime, ROLE_LABELS } from '../../lib/format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented'
import { SelectField } from '@/components/ui/select-field'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { FormSection } from './common'

const ROLES: Role[] = ['operator', 'office_manager', 'rop']
const GROUP_TITLE: Record<Role, string> = { operator: 'Operatorlar', office_manager: 'Ofis menejerlari', rop: 'ROP' }
const ROLE_HINT: Record<Role, string> = {
  operator: "Lidlar bilan ishlaydi, uchrashuvga yozadi",
  office_manager: "Uchrashuvlarni o'tkazadi, shartnoma tuzadi",
  rop: "Hamma narsani ko'radi va sozlaydi",
}

const name = (u: User) => u.full_name || u.username

function useUsersAll() {
  return useQuery({ queryKey: ['users', 'all'], queryFn: () => api<Paginated<User>>('/users/') })
}

type Queue = DistributionStatus['operators'][number]

/** Xodimlar (ROP): rol bo'yicha guruh; operatorlarda yuklama va navbat bilan taqsimlash. */
export function UsersTab() {
  const q = useUsersAll()
  const dist = useQuery({ queryKey: ['distribution'], queryFn: () => api<DistributionStatus>('/distribution/') })
  const [showInactive, setShowInactive] = useState(false)
  const [edit, setEdit] = useState<User | 'new' | null>(null)
  const [newRole, setNewRole] = useState<Role>('operator')
  const [off, setOff] = useState<User | null>(null)

  const all = q.data?.results ?? []
  const active = all.filter((u) => u.is_active !== false)
  const inactiveCount = all.length - active.length
  const shown = showInactive ? all : active
  const queue = new Map<number, Queue>((dist.data?.operators ?? []).map((o) => [o.id, o]))

  const openNew = (role: Role = 'operator') => {
    setNewRole(role)
    setEdit('new')
  }

  const counts = ROLES.map((r) => ({ r, n: active.filter((u) => u.role === r).length })).filter((x) => x.n)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted tabular-nums">
          {active.length ? `${active.length} ta faol xodim` : 'Xodimlar'}
          {counts.map((c) => ` · ${ROLE_LABELS[c.r]} ${c.n}`).join('')}
        </p>
        <div className="flex items-center gap-4">
          {inactiveCount > 0 && (
            <label className="flex items-center gap-2 text-sm text-muted">
              <Switch size="sm" checked={showInactive} onCheckedChange={setShowInactive} />
              O'chirilganlar <span className="tabular-nums">{inactiveCount}</span>
            </label>
          )}
          <Button size="sm" onClick={() => openNew()}><Plus /> Xodim qo'shish</Button>
        </div>
      </div>

      {q.isPending ? (
        <Skeleton lines={6} />
      ) : q.isError ? (
        <ErrorBox error={q.error} onRetry={() => q.refetch()} />
      ) : !shown.length ? (
        <Card>
          <Empty icon={Users} hint="Xodim qo'shing — u login va parol bilan tizimga kiradi." action={<Button variant="outline" size="sm" onClick={() => openNew()}><Plus /> Xodim qo'shish</Button>}>
            Xodim yo'q
          </Empty>
        </Card>
      ) : (
        ROLES.map((role) => {
          const list = shown.filter((u) => (u.role ?? 'operator') === role)
          if (!list.length && role !== 'operator') return null
          return (
            <Card key={role} className="overflow-hidden">
              <div className="flex items-center gap-2.5 border-b border-line px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-medium">{GROUP_TITLE[role]}</h3>
                  <p className="text-xs text-muted">{ROLE_HINT[role]}</p>
                </div>
                <span className="text-xs text-muted tabular-nums">{list.length}</span>
                <Button variant="ghost" size="icon-sm" aria-label={`${GROUP_TITLE[role]}ga xodim qo'shish`} title="Shu rolda xodim qo'shish" onClick={() => openNew(role)}>
                  <Plus size={14} />
                </Button>
              </div>
              {role === 'operator' && dist.data && <DistributionBar status={dist.data} />}
              {list.length ? (
                <ul className="divide-y divide-line-soft">
                  {list.map((u) => (
                    <UserRow key={u.id} user={u} queue={queue.get(u.id)} onEdit={() => setEdit(u)} onOff={() => setOff(u)} />
                  ))}
                </ul>
              ) : (
                <p className="px-4 py-6 text-center text-sm text-muted">Operator yo'q — lidlar taqsimlanmaydi</p>
              )}
            </Card>
          )
        })
      )}

      {edit && <UserForm user={edit === 'new' ? undefined : edit} initialRole={newRole} onClose={() => setEdit(null)} />}
      {off && <DeactivateForm user={off} users={all} onClose={() => setOff(null)} />}
    </div>
  )
}

function UserRow({ user: u, queue, onEdit, onOff }: { user: User; queue?: Queue; onEdit: () => void; onOff: () => void }) {
  const inactive = u.is_active === false
  const isOp = u.role === 'operator'
  return (
    <li className={cn('group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-panel-2/40', inactive && 'opacity-60')}>
      <Avatar name={name(u)} seed={u.id} size={32} />
      <button type="button" onClick={onEdit} className="min-w-0 flex-1 rounded-sm text-left focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-sm font-medium">{name(u)}</span>
          {inactive && <Badge variant="neutral">O'chirilgan</Badge>}
          {!inactive && isOp && !u.accepts_leads && <Badge variant="warning">Lid olmaydi</Badge>}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
          <span>@{u.username}</span>
          {u.pbx_extension && <span>· ichki {u.pbx_extension}</span>}
          {!inactive && isOp && queue && <span className="tabular-nums sm:hidden">· {queue.new_leads} yangi lid</span>}
          {u.telegram_chat_id && (
            <span className="inline-flex items-center gap-1" title="Telegram bildirishnomalari ulangan">
              · <Send size={11} aria-hidden /> Telegram
            </span>
          )}
        </div>
      </button>
      {!inactive && isOp && queue && (
        <div className="hidden w-32 shrink-0 text-right sm:block">
          <div className="text-sm tabular-nums">{queue.new_leads} <span className="text-xs text-muted">yangi lid</span></div>
          <div className="truncate text-xs text-muted" title="Oxirgi lid berilgan vaqt">{queue.last_lead_assigned_at ? dateTime(queue.last_lead_assigned_at) : 'lid berilmagan'}</div>
        </div>
      )}
      {!isOp && (
        <div className="hidden w-32 shrink-0 text-right sm:block">
          <div className="truncate text-sm">{u.last_login ? dateTime(u.last_login) : 'Kirmagan'}</div>
          <div className="text-xs text-muted">oxirgi kirish</div>
        </div>
      )}
      <div className="flex shrink-0 items-center gap-0.5 transition-opacity duration-150 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
        <Button variant="ghost" size="icon-sm" aria-label={`${name(u)} — tahrirlash`} title="Tahrirlash" onClick={onEdit}><Pencil size={14} /></Button>
        {!inactive && (
          <Button variant="ghost" size="icon-sm" className="hover:bg-danger/10 hover:text-danger-text" aria-label={`${name(u)} — o'chirish`} title="O'chirish" onClick={onOff}>
            <UserX size={14} />
          </Button>
        )}
      </div>
    </li>
  )
}

/** Navbat bilan taqsimlash: holat va «Hozir taqsimlash». */
function DistributionBar({ status }: { status: DistributionStatus }) {
  const qc = useQueryClient()
  const run = useMutation({
    mutationFn: () => api<{ assigned: number; unassigned: number }>('/distribution/', { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['distribution'] })
      qc.invalidateQueries({ queryKey: ['leads'] })
    },
  })
  const receiving = status.operators.filter((o) => o.accepts_leads).length
  return (
    <div className="space-y-2 border-b border-line bg-panel-2/40 px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Shuffle size={14} className="shrink-0 text-muted" aria-hidden />
        <div className="min-w-0 flex-1 text-xs text-muted">
          <span className={cn('font-medium', status.work_time ? 'text-success-text' : 'text-text')}>{status.work_time ? 'Ish vaqti' : 'Ish vaqtidan tashqari'}</span>
          {' · '}navbatda {receiving} operator · taqsimlanmagan{' '}
          <span className={cn('font-medium tabular-nums', status.unassigned ? 'text-warning-text' : 'text-text')}>{status.unassigned}</span>
          {run.isSuccess && <span className="text-success-text"> · taqsimlandi {run.data.assigned}, qoldi {run.data.unassigned}</span>}
        </div>
        <Button variant="outline" size="sm" disabled={!status.unassigned || run.isPending} onClick={() => run.mutate()}>
          Hozir taqsimlash
        </Button>
      </div>
      {run.isError && <ErrorBox error={run.error} />}
    </div>
  )
}

function UserForm({ user, initialRole, onClose }: { user?: User; initialRole: Role; onClose: () => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({
    username: user?.username ?? '',
    first_name: user?.first_name ?? '',
    last_name: user?.last_name ?? '',
    role: (user?.role ?? initialRole) as Role,
    phone: user?.phone ?? '',
    pbx_extension: user?.pbx_extension ?? '',
    accepts_leads: user?.accepts_leads ?? true,
    password: '',
  })
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }))
  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = { ...f }
      if (!f.password) delete body.password
      return user ? api<User>(`/users/${user.id}/`, { method: 'PATCH', body }) : api<User>('/users/', { method: 'POST', body })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] })
      qc.invalidateQueries({ queryKey: ['distribution'] })
      qc.invalidateQueries({ queryKey: ['me'] })
      onClose()
    },
  })
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <form onSubmit={(e: FormEvent) => (e.preventDefault(), save.mutate())} className="flex min-h-0 flex-1 flex-col">
          <SheetHeader>
            <SheetTitle>{user ? name(user) : 'Yangi xodim'}</SheetTitle>
            <SheetDescription>{user ? `@${user.username}${user.last_login ? ` · oxirgi kirish ${dateTime(user.last_login)}` : ''}` : 'Login va parol bilan tizimga kiradi'}</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <FormSection title="Ism va familiya" htmlFor="u-first">
              <div className="grid grid-cols-2 gap-2">
                <Input id="u-first" placeholder="Ism" value={f.first_name} onChange={(e) => set('first_name', e.target.value)} autoFocus={!user} />
                <Input placeholder="Familiya" aria-label="Familiya" value={f.last_name} onChange={(e) => set('last_name', e.target.value)} />
              </div>
            </FormSection>
            <FormSection title="Rol" hint={ROLE_HINT[f.role]}>
              <SegmentedControl label="Rol" value={f.role} onChange={(r) => set('role', r)} items={ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} className="w-full [&>*]:flex-1" />
            </FormSection>
            <FormSection title="Kirish" htmlFor="u-login" hint={user ? "Parolni o'zgartirmaslik uchun bo'sh qoldiring" : undefined}>
              <Input id="u-login" placeholder="Login" autoComplete="off" value={f.username} onChange={(e) => set('username', e.target.value)} required />
              <Input
                type="password"
                aria-label={user ? 'Yangi parol' : 'Parol'}
                autoComplete="new-password"
                placeholder={user ? 'Yangi parol' : 'Parol'}
                value={f.password}
                onChange={(e) => set('password', e.target.value)}
                required={!user}
              />
            </FormSection>
            <FormSection title="Aloqa" htmlFor="u-phone" hint="Ichki raqam — qo'ng'iroqni xodimga bog'lash va kartadan qo'ng'iroq qilish uchun">
              <div className="grid grid-cols-2 gap-2">
                <Input id="u-phone" placeholder="Telefon" value={f.phone} onChange={(e) => set('phone', e.target.value)} />
                <Input placeholder="Ichki raqam (onlinePBX)" aria-label="Ichki raqam (onlinePBX)" value={f.pbx_extension} onChange={(e) => set('pbx_extension', e.target.value)} />
              </div>
            </FormSection>
            {f.role === 'operator' && (
              <section className="flex items-start justify-between gap-4 px-5 py-4">
                <label htmlFor="u-accepts" className="min-w-0">
                  <span className="text-sm font-medium">Yangi lid oladi</span>
                  <span className="block text-xs text-muted">O'chirilsa navbat bilan taqsimlashda qatnashmaydi (ta'til, kasal)</span>
                </label>
                <Switch id="u-accepts" checked={f.accepts_leads} onCheckedChange={(v) => set('accepts_leads', v)} />
              </section>
            )}
            {save.isError && <div className="px-5 pb-4"><ErrorBox error={save.error} /></div>}
          </div>
          <SheetFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Bekor</Button>
            <Button className="ml-auto" disabled={save.isPending || !f.username.trim()}>{user ? 'Saqlash' : "Qo'shish"}</Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}

function DeactivateForm({ user, users, onClose }: { user: User; users: User[]; onClose: () => void }) {
  const qc = useQueryClient()
  const [to, setTo] = useState('')
  const act = useMutation({
    mutationFn: () => api(`/users/${user.id}/deactivate/`, { method: 'POST', body: to ? { transfer_to: Number(to) } : {} }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] })
      qc.invalidateQueries({ queryKey: ['leads'] })
      qc.invalidateQueries({ queryKey: ['distribution'] })
      onClose()
    },
  })
  const same = users.filter((u) => u.id !== user.id && u.is_active !== false && u.role === user.role)
  const office = user.role === 'office_manager'
  return (
    <Modal title={`${name(user)} o'chirilsinmi?`} onClose={onClose}>
      <p className="mb-4 text-sm text-muted">Xodim tizimga kira olmaydi, tarix saqlanadi.</p>
      <label htmlFor="deact-to" className="mb-1.5 block text-sm font-medium">{office ? 'Kelajakdagi uchrashuvlari kimga o\'tadi' : 'Lidlari kimga o\'tadi'}</label>
      <SelectField id="deact-to" value={to} onChange={(e) => setTo(e.target.value)}>
        <option value="">{office ? 'Tanlang…' : "Hech kimga (taqsimlanmagan bo'lib qoladi)"}</option>
        {same.map((u) => (
          <option key={u.id} value={u.id}>{name(u)}</option>
        ))}
      </SelectField>
      {act.isError && <div className="mt-2"><ErrorBox error={act.error} /></div>}
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Bekor</Button>
        <Button variant="destructive" disabled={act.isPending} onClick={() => act.mutate()}>O'chirish</Button>
      </div>
    </Modal>
  )
}
