import { useQuery } from '@tanstack/react-query'
import { FolderOpen, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { api, listOf } from '../../api/client'
import { useContracts, usePayments } from '../../api/contracts'
import { useAddNote } from '../../api/queries'
import type { Note, Paginated } from '../../api/types'
import { Attachment, FileButton } from '../../components/Attachment'
import { ErrorBox } from '../../components/ui'
import { dateOnly, moneyExact as money } from '../../lib/format'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

const MAX_MB = 20

/** TZ 12 "Fayllar": lidning hamma fayllari bir joyda — izohdagi fayllar (pasport, rasm, ovoz),
 *  shartnoma hujjati va to'lov cheklari. Yangi fayl izoh sifatida qo'shiladi (lentada ham ko'rinadi). */
export function FilesCard({ leadId }: { leadId: number }) {
  const notes = useQuery({
    queryKey: ['lead-files', leadId],
    queryFn: () => api<Paginated<Note> | Note[]>('/notes/', { query: { lead: leadId, has_file: true, page_size: 100 } }),
  })
  const contracts = useContracts({ lead: leadId })
  const payments = usePayments({ lead: leadId, page_size: 100 })
  const add = useAddNote(leadId)
  const ref = useRef<HTMLInputElement>(null)
  const [tooBig, setTooBig] = useState(false)
  const [over, setOver] = useState(false)

  const noteFiles = listOf(notes.data).filter((n) => n.file_url)
  const docs = listOf(contracts.data).filter((c) => c.has_document)
  const receipts = listOf(payments.data).filter((p) => p.has_receipt)
  const total = noteFiles.length + docs.length + receipts.length
  const loading = notes.isLoading || contracts.isLoading || payments.isLoading

  async function upload(files: FileList | File[] | null | undefined) {
    const list = Array.from(files ?? [])
    if (!list.length) return
    const big = list.filter((f) => f.size > MAX_MB * 1024 * 1024)
    setTooBig(big.length > 0)
    // Bir nechta fayl ketma-ket yuklanadi: har biri lentada alohida yozuv.
    for (const f of list.filter((x) => !big.includes(x))) {
      try {
        await add.mutateAsync({ text: '', file: f })
      } catch {
        break
      }
    }
    if (ref.current) ref.current.value = ''
  }

  return (
    <Card asChild><section
      className={`p-4 ${over ? 'outline-2 outline-dashed outline-primary' : ''}`}
      aria-label="Fayllar"
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files) }}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <FolderOpen size={15} /> Fayllar {total > 0 && <span className="font-normal text-muted">{total}</span>}
        </h3>
        <input ref={ref} type="file" multiple className="hidden" onChange={(e) => upload(e.target.files)} aria-label="Fayl tanlash" />
        <Button variant="ghost" className="h-10 px-2 text-xs" onClick={() => ref.current?.click()} disabled={add.isPending}>
          <Upload size={14} /> {add.isPending ? 'Yuklanmoqda…' : 'Yuklash'}
        </Button>
      </div>
      {tooBig && <div className="mb-2 text-xs text-danger-text">Fayl {MAX_MB} MB dan katta bo'lmasin</div>}
      {add.isError && <div className="mb-2"><ErrorBox error={add.error} /></div>}
      {loading ? (
        <div className="h-10 animate-pulse rounded-lg bg-line" />
      ) : !total ? (
        <p className="rounded-lg border border-dashed border-line p-4 text-center text-xs text-muted">
          Hali fayl yo'q. Pasport nusxasi, rasm yoki boshqa hujjatni shu yerga sudrab tashlang yoki «Yuklash»ni bosing.
        </p>
      ) : (
        <ul className="space-y-2">
          {docs.map((c) => (
            <li key={`c${c.id}`} className="text-sm">
              <FileButton path={`/contracts/${c.id}/document/`} name={`Shartnoma № ${c.number}`} icon="doc" />
            </li>
          ))}
          {receipts.map((p) => (
            <li key={`p${p.id}`} className="text-sm">
              <FileButton path={`/payments/${p.id}/receipt/`} name={`Chek · ${money(p.amount, p.currency)} · ${dateOnly(p.paid_at)}`} />
            </li>
          ))}
          {noteFiles.map((n) => (
            <li key={`n${n.id}`} className="border-t border-line pt-2 first:border-t-0 first:pt-0">
              <Attachment path={n.file_url!} name={n.file_name} kind={n.kind} />
              <div className="text-xs text-muted">{n.author?.full_name ?? '—'} · {dateOnly(n.created_at)}</div>
            </li>
          ))}
        </ul>
      )}
    </section></Card>
  )
}
