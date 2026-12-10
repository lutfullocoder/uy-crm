import { Check, Pencil, Phone, Plus, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useOriginate } from '../../api/deals'
import { useAddPhone, useUpdateContact } from '../../api/queries'
import type { Lead } from '../../api/types'
import { Avatar, ErrorBox } from '../../components/ui'
import { phone } from '../../lib/format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function ContactBlock({ lead }: { lead: Lead }) {
  const c = lead.contact
  const update = useUpdateContact(lead.id)
  const addPhone = useAddPhone(lead.id)
  const originate = useOriginate()
  const [copied, setCopied] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(c.full_name ?? '')
  const [newPhone, setNewPhone] = useState<string | null>(null)

  function saveName(e: FormEvent) {
    e.preventDefault()
    update.mutate({ id: c.id, full_name: name.trim() }, { onSuccess: () => setEditing(false) })
  }

  function savePhone(e: FormEvent) {
    e.preventDefault()
    if (!newPhone) return
    addPhone.mutate({ id: c.id, phone: newPhone }, { onSuccess: () => setNewPhone(null) })
  }

  return (
    <section className="px-4 py-3" aria-label="Kontakt">
      <h4 className="pb-2 text-xs font-medium uppercase tracking-wide text-faint">Kontakt</h4>
      <div className="flex items-center gap-3">
        <Avatar name={c.full_name || '?'} seed={c.id} size={40} />
        <div className="min-w-0 flex-1">
          {editing ? (
            <form onSubmit={saveName} className="flex items-center gap-1">
              <Input className="py-2" value={name} onChange={(e) => setName(e.target.value)} autoFocus aria-label="Ism" />
              <Button className="p-2" disabled={update.isPending} aria-label="Saqlash">
                <Check size={16} />
              </Button>
              <Button type="button" variant="ghost" className="p-2" onClick={() => setEditing(false)} aria-label="Bekor">
                <X size={16} />
              </Button>
            </form>
          ) : (
            <button className="group flex max-w-full items-center gap-2 text-left" onClick={() => setEditing(true)}>
              <span className="truncate text-sm font-semibold">{c.full_name || 'Nomsiz mijoz'}</span>
              <Pencil size={14} className="shrink-0 text-muted group-hover:text-primary-text" />
            </button>
          )}
          <div className="text-xs text-muted">Mijoz #{c.id}</div>
        </div>
      </div>
      {update.isError && <div className="mt-2"><ErrorBox error={update.error} /></div>}

      <div className="mt-3 space-y-1">
        {c.phones.map((p, i) => (
          <div key={p} className="flex items-center gap-1 rounded-md pl-2 text-sm hover:bg-panel-2">
            <button
              type="button"
              className="flex min-h-10 flex-1 items-center gap-2 text-left"
              title="Nusxalash"
              onClick={() => navigator.clipboard?.writeText(p).then(() => setCopied(p))}
            >
              <span className="font-medium">{phone(p)}</span>
              <span className="text-xs text-muted">{copied === p ? 'nusxalandi' : i === 0 ? 'asosiy' : "qo'shimcha"}</span>
            </button>
            <Button
              type="button"
 variant="ghost" className="w-10 px-0 text-primary-text"
              aria-label={`${phone(p)} raqamiga qo'ng'iroq`}
              title="onlinePBX orqali qo'ng'iroq"
              disabled={originate.isPending}
              onClick={() => originate.mutate({ lead: lead.id, phone: p })}
            >
              <Phone size={16} />
            </Button>
          </div>
        ))}
        {originate.isError && <ErrorBox error={originate.error} />}
        {originate.isSuccess && <p className="text-xs text-success-text">Qo'ng'iroq boshlandi: avval sizning telefoningiz jiringlaydi.</p>}
        {newPhone === null ? (
          <Button variant="ghost" className="w-full justify-start text-xs" onClick={() => setNewPhone('')}>
            <Plus size={14} /> Raqam qo'shish
          </Button>
        ) : (
          <form onSubmit={savePhone} className="flex gap-1">
            <Input className="py-2" type="tel" placeholder="+998…" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} autoFocus aria-label="Yangi raqam" />
            <Button className="p-2" disabled={addPhone.isPending} aria-label="Qo'shish">
              <Check size={16} />
            </Button>
            <Button type="button" variant="ghost" className="p-2" onClick={() => setNewPhone(null)} aria-label="Bekor">
              <X size={16} />
            </Button>
          </form>
        )}
        {addPhone.isError && <ErrorBox error={addPhone.error} />}
      </div>
    </section>
  )
}
