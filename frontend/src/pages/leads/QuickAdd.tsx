import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api, ApiError } from '../../api/client'
import { useSources } from '../../api/queries'
import type { Lead, Stage } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { ErrorBox } from '../../components/ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'

interface PhoneCheck {
  exists: boolean
  lead_id: number | null
  contact_name: string
  stage: string
  can_open: boolean
}

/**
 * Ustun tepasidagi tez qo'shish (amoCRM'dagi «Быстрое добавление»): ism va telefon — lid shu etapda paydo bo'ladi.
 * Lid avval voronkaning birinchi etapiga tushadi, keyin shu etapga o'tkaziladi; etap sharti bajarilmasa
 * `onNeedsDialog` orqali to'ldirish oynasi ochiladi.
 */
export function QuickAdd({ stage, pipeline, onClose, onNeedsDialog }: {
  stage: Stage
  pipeline: number
  onClose: () => void
  onNeedsDialog: (lead: Lead, error: unknown) => void
}) {
  const qc = useQueryClient()
  const isOffice = useAuth().hasRole('office_manager')
  const sources = useSources()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [source, setSource] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [dup, setDup] = useState<PhoneCheck | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (phone.replace(/\D/g, '').length < 9) return setError(new Error("Telefon raqamini to'liq kiriting"))
    setPending(true)
    setError(null)
    try {
      // Bazada bor raqam yangi lid ochmaydi — avval ko'rsatamiz.
      const check = await api<PhoneCheck>('/leads/check-phone/', { query: { phone } })
      if (check.exists) {
        setDup(check)
        return
      }
      const lead = await api<Lead>('/leads/', {
        method: 'POST',
        body: { name, phone, pipeline, source: source ? Number(source) : null },
      })
      if (lead.stage.id !== stage.id) {
        try {
          await api(`/leads/${lead.id}/move/`, { method: 'POST', body: { stage: stage.id } })
        } catch (err) {
          if (err instanceof ApiError && err.status === 400) onNeedsDialog(lead, err)
          else throw err
        }
      }
      qc.invalidateQueries({ queryKey: ['leads'] })
      setName('')
      setPhone('')
      setDup(null)
    } catch (err) {
      setError(err)
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} className="mb-2 space-y-2 rounded-lg border border-line bg-panel p-2 shadow-xs" aria-label={`${stage.name} etapiga tez qo'shish`}>
      <Input className="h-8" placeholder="Ism" value={name} onChange={(e) => setName(e.target.value)} autoFocus aria-label="Ism" />
      <Input className="h-8" type="tel" placeholder="+998 90 123 45 67" required value={phone}
        onChange={(e) => { setPhone(e.target.value); setDup(null) }} aria-label="Telefon" />
      {isOffice && (
        <NativeSelect className="h-8" value={source} onChange={(e) => setSource(e.target.value)} required aria-label="Manba">
          <option value="">Manba…</option>
          {sources.data?.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </NativeSelect>
      )}
      {dup && (
        <p className="rounded-md bg-warning/15 px-2 py-1 text-xs text-warning-text">
          Bu raqam bazada bor: {dup.contact_name || 'Nomsiz'}, «{dup.stage}».{' '}
          {dup.can_open && dup.lead_id && <Link to={`/leads/${dup.lead_id}`} className="font-medium underline">Ochish</Link>}
        </p>
      )}
      {error != null && <ErrorBox error={error} />}
      <div className="flex gap-1">
        <Button size="sm" disabled={pending}>{pending ? 'Qo‘shilmoqda…' : "Qo'shish"}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>Bekor</Button>
      </div>
    </form>
  )
}
