import { Checkbox } from '@/components/ui/checkbox'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, UserX } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { api } from '../../api/client'
import type { DistributionStatus, Paginated, Role, User } from '../../api/types'
import { Avatar, ErrorBox, Modal, PageLoader } from '../../components/ui'
import { dateTime, ROLE_LABELS } from '../../lib/format'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/ui/select-field'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

function useUsersAll() {
  return useQuery({ queryKey: ['users', 'all'], queryFn: () => api<Paginated<User>>('/users/') })
}

function UserForm({ user, onClose }: { user?: User; onClose: () => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({
    username: user?.username ?? '',
    first_name: user?.first_name ?? '',
    last_name: user?.last_name ?? '',
    role: (user?.role ?? 'operator') as Role,
    phone: user?.phone ?? '',
    pbx_extension: user?.pbx_extension ?? '',
    accepts_leads: user?.accepts_leads ?? true,
    password: '',
  })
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
    <Modal title={user ? 'Xodimni tahrirlash' : 'Yangi xodim'} onClose={onClose}>
      <form onSubmit={(e: FormEvent) => (e.preventDefault(), save.mutate())} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <Input  placeholder="Ism" value={f.first_name} onChange={(e) => setF({ ...f, first_name: e.target.value })} />
          <Input  placeholder="Familiya" value={f.last_name} onChange={(e) => setF({ ...f, last_name: e.target.value })} />
        </div>
        <Input  placeholder="Login" autoComplete="off" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required />
        <Input
          
          type="password"
          autoComplete="new-password"
          placeholder={user ? "Yangi parol (o'zgartirmaslik uchun bo'sh)" : 'Parol'}
          value={f.password}
          onChange={(e) => setF({ ...f, password: e.target.value })}
          required={!user}
        />
        <div className="flex gap-1">
          {(['operator', 'office_manager', 'rop'] as Role[]).map((r) => (
            <Button type="button" key={r} onClick={() => setF({ ...f, role: r })} variant={f.role === r ? 'selected' : 'outline'} className="flex-1">
              {ROLE_LABELS[r]}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Input  placeholder="Telefon" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          <Input  placeholder="Ichki raqam (onlinePBX)" value={f.pbx_extension} onChange={(e) => setF({ ...f, pbx_extension: e.target.value })} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={f.accepts_leads} onCheckedChange={(v) => setF({ ...f, accepts_leads: v === true })} /> Yangi lid oladi (taqsimlashda qatnashadi)
        </label>
        {save.isError && <ErrorBox error={save.error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Bekor</Button>
          <Button  disabled={save.isPending}>Saqlash</Button>
        </div>
      </form>
    </Modal>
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
      onClose()
    },
  })
  const same = users.filter((u) => u.id !== user.id && u.is_active && u.role === user.role)
  return (
    <Modal title={`${user.full_name || user.username} — o'chirish`} onClose={onClose}>
      <p className="mb-4 text-sm text-muted">
        Xodim tizimga kira olmaydi, tarix saqlanadi. {user.role === 'office_manager' ? 'Kelajakdagi uchrashuvlari' : 'Lidlari'} kimga o'tkazilsin?
      </p>
      <SelectField  value={to} onChange={(e) => setTo(e.target.value)} aria-label="Kimga">
        <option value="">{user.role === 'office_manager' ? 'Tanlang…' : "Hech kimga (taqsimlanmagan bo'lib qoladi)"}</option>
        {same.map((u) => (
          <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
        ))}
      </SelectField>
      {act.isError && <div className="mt-2"><ErrorBox error={act.error} /></div>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Bekor</Button>
        <Button variant="destructive" disabled={act.isPending} onClick={() => act.mutate()}>O'chirish</Button>
      </div>
    </Modal>
  )
}

function Distribution() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['distribution'], queryFn: () => api<DistributionStatus>('/distribution/') })
  const run = useMutation({
    mutationFn: () => api<{ assigned: number; unassigned: number }>('/distribution/', { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['distribution'] })
      qc.invalidateQueries({ queryKey: ['leads'] })
    },
  })
  if (!q.data) return null
  return (
    <Card className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Lid taqsimlash (navbat bilan)</h3>
          <p className="text-xs text-muted">
            {q.data.work_time ? 'Hozir ish vaqti' : 'Ish vaqtidan tashqari'} · taqsimlanmagan: <b>{q.data.unassigned}</b>
          </p>
        </div>
        <Button  disabled={!q.data.unassigned || run.isPending} onClick={() => run.mutate()}>Hozir taqsimlash</Button>
      </div>
      {run.isSuccess && <div className="text-sm text-success-text">Taqsimlandi: {run.data.assigned}, qoldi: {run.data.unassigned}</div>}
      {run.isError && <ErrorBox error={run.error} />}
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted">
          <tr><th className="py-1 font-medium">Operator</th><th className="py-1 font-medium">Lid oladi</th><th className="py-1 font-medium">Yuklama</th><th className="py-1 font-medium">Oxirgi lid</th></tr>
        </thead>
        <tbody>
          {q.data.operators.map((o) => (
            <tr key={o.id} className="border-t border-line">
              <td className="py-2">{o.full_name}</td>
              <td className="py-2">{o.accepts_leads ? 'Ha' : <span className="text-danger-text">Yo'q</span>}</td>
              <td className="py-2">{o.new_leads}</td>
              <td className="py-2 text-muted">{dateTime(o.last_lead_assigned_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

export function UsersTab() {
  const q = useUsersAll()
  const [edit, setEdit] = useState<User | 'new' | null>(null)
  const [off, setOff] = useState<User | null>(null)
  if (q.isPending) return <PageLoader />
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />
  const users = q.data.results
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button  onClick={() => setEdit('new')}><Plus size={16} /> Xodim</Button>
      </div>
      <Card className="divide-y divide-line">
        {users.map((u) => (
          <div key={u.id} className={`flex items-center gap-4 px-4 py-2 text-sm ${u.is_active === false ? 'opacity-50' : ''}`}>
            <Avatar name={u.full_name || u.username} seed={u.id} size={34} />
            <div className="min-w-0 flex-1">
              <div className="font-medium">{u.full_name || u.username} <span className="font-normal text-muted">@{u.username}</span></div>
              <div className="text-xs text-muted">
                {u.role && ROLE_LABELS[u.role]}
                {u.pbx_extension && ` · ichki ${u.pbx_extension}`}
                {u.role === 'operator' && !u.accepts_leads && ' · lid olmaydi'}
                {u.telegram_chat_id && ' · Telegram'}
                {u.is_active === false && " · o'chirilgan"}
              </div>
            </div>
            <Button variant="ghost" className="p-2" onClick={() => setEdit(u)} aria-label="Tahrirlash"><Pencil size={14} /></Button>
            {u.is_active !== false && (
              <Button variant="ghost" className="p-2 text-danger-text" onClick={() => setOff(u)} aria-label="O'chirish"><UserX size={14} /></Button>
            )}
          </div>
        ))}
      </Card>
      <Distribution />
      {edit && <UserForm user={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
      {off && <DeactivateForm user={off} users={users} onClose={() => setOff(null)} />}
    </div>
  )
}
