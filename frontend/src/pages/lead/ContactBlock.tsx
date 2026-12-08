import { Check, Pencil, Phone, Plus, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAddPhone, useUpdateContact } from '../../api/queries'
import type { Lead } from '../../api/types'
import { Avatar, ErrorBox } from '../../components/ui'
import { phone } from '../../lib/format'

export function ContactBlock({ lead }: { lead: Lead }) {
  const c = lead.contact
  const update = useUpdateContact(lead.id)
  const addPhone = useAddPhone(lead.id)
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
    <div className="card p-4">
      <div className="flex items-center gap-4">
        <Avatar name={c.full_name || '?'} seed={c.id} size={52} />
        <div className="min-w-0 flex-1">
          {editing ? (
            <form onSubmit={saveName} className="flex items-center gap-1">
              <input className="input py-2" value={name} onChange={(e) => setName(e.target.value)} autoFocus aria-label="Ism" />
              <button className="btn-primary p-2" disabled={update.isPending} aria-label="Saqlash">
                <Check size={16} />
              </button>
              <button type="button" className="btn-ghost p-2" onClick={() => setEditing(false)} aria-label="Bekor">
                <X size={16} />
              </button>
            </form>
          ) : (
            <button className="group flex max-w-full items-center gap-2 text-left" onClick={() => setEditing(true)}>
              <span className="truncate text-lg font-semibold">{c.full_name || 'Nomsiz mijoz'}</span>
              <Pencil size={14} className="shrink-0 text-muted group-hover:text-primary-text" />
            </button>
          )}
          <div className="text-xs text-muted">Mijoz #{c.id}</div>
        </div>
      </div>
      {update.isError && <div className="mt-2"><ErrorBox error={update.error} /></div>}

      <div className="mt-4 space-y-2">
        {c.phones.map((p) => (
          <a
            key={p}
            href={`tel:${p}`}
            className="flex items-center justify-between rounded-lg bg-panel-2 px-4 py-2 text-sm hover:bg-primary/10"
          >
            <span className="font-medium">{phone(p)}</span>
            <Phone size={16} className="text-primary-text" />
          </a>
        ))}
        {newPhone === null ? (
          <button className="btn-ghost w-full justify-start text-xs" onClick={() => setNewPhone('')}>
            <Plus size={14} /> Raqam qo'shish
          </button>
        ) : (
          <form onSubmit={savePhone} className="flex gap-1">
            <input className="input py-2" type="tel" placeholder="+998…" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} autoFocus aria-label="Yangi raqam" />
            <button className="btn-primary p-2" disabled={addPhone.isPending} aria-label="Qo'shish">
              <Check size={16} />
            </button>
            <button type="button" className="btn-ghost p-2" onClick={() => setNewPhone(null)} aria-label="Bekor">
              <X size={16} />
            </button>
          </form>
        )}
        {addPhone.isError && <ErrorBox error={addPhone.error} />}
      </div>
    </div>
  )
}
