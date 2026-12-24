import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../../api/client'
import { usePipelines, useSources } from '../../api/queries'
import type { Lead } from '../../api/types'
import { ErrorBox, Modal } from '../../components/ui'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/ui/select-field'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'

interface PhoneCheck {
  exists: boolean
  lead_id: number | null
  contact_name: string
  stage: string
  responsible: string
  can_open: boolean
}

export function NewLeadDialog({ pipeline, onClose }: { pipeline?: number; onClose: () => void }) {
  const nav = useNavigate()
  const qc = useQueryClient()
  const sources = useSources()
  const pipelines = (usePipelines().data ?? []).filter((p) => p.is_active)
  const [name, setName] = useState('')
  const [phoneValue, setPhone] = useState('')
  const [source, setSource] = useState('')
  const [target, setTarget] = useState(pipeline ? String(pipeline) : '')
  const [dup, setDup] = useState<PhoneCheck | null>(null)

  // Oyna Layout'dan ham ochiladi — sahifa almashganda o'zi yopilmaydi.
  function openLead(id: number) {
    onClose()
    nav(`/leads/${id}`)
  }

  const create = useMutation({
    mutationFn: () =>
      api<Lead>('/leads/', {
        method: 'POST',
        body: { name, phone: phoneValue, pipeline: target ? Number(target) : undefined, source: source ? Number(source) : null },
      }),
    onSuccess: (lead) => {
      qc.invalidateQueries({ queryKey: ['leads'] })
      openLead(lead.id)
    },
  })

  async function checkPhone() {
    if (phoneValue.replace(/\D/g, '').length < 9) return setDup(null)
    try {
      setDup(await api<PhoneCheck>('/leads/check-phone/', { query: { phone: phoneValue } }))
    } catch {
      setDup(null)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    create.mutate()
  }

  return (
    <Modal title="Yangi lid" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label className="mb-1.5" htmlFor="nl-phone">Telefon *</Label>
          <Input
            id="nl-phone"
            
            type="tel"
            placeholder="+998 90 123 45 67"
            value={phoneValue}
            onChange={(e) => setPhone(e.target.value)}
            onBlur={checkPhone}
            required
            autoFocus
          />
          {dup?.exists && (
            <div className="mt-2 rounded-lg bg-warning/12 px-4 py-2 text-xs text-warning-text">
              Bu raqam bazada bor: <b>{dup.contact_name || 'Nomsiz'}</b>, etap «{dup.stage}»
              {dup.responsible && `, mas'ul: ${dup.responsible}`}.{' '}
              {dup.can_open && dup.lead_id && (
                <button type="button" className="font-medium text-primary-text underline" onClick={() => openLead(dup.lead_id!)}>
                  Ochish
                </button>
              )}
            </div>
          )}
        </div>
        <div>
          <Label className="mb-1.5" htmlFor="nl-name">Ism</Label>
          <Input id="nl-name"  value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        {pipelines.length > 1 && (
          <div>
            <Label className="mb-1.5" htmlFor="nl-pipeline">Voronka</Label>
            <SelectField id="nl-pipeline" value={target || String(pipelines[0].id)} onChange={(e) => setTarget(e.target.value)}>
              {pipelines.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </SelectField>
          </div>
        )}
        <div>
          <Label className="mb-1.5" htmlFor="nl-source">Manba</Label>
          <SelectField id="nl-source"  value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">Tanlanmagan</option>
            {sources.data?.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </SelectField>
        </div>
        {create.isError && <ErrorBox error={create.error} />}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>Bekor qilish</Button>
          <Button type="submit"  disabled={create.isPending}>
            {create.isPending ? 'Saqlanmoqda…' : 'Yaratish'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
