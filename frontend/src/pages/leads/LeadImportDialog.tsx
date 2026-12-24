import { Input } from '@/components/ui/input'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useState } from 'react'
import { api, ApiError, downloadFile } from '../../api/client'
import type { components } from '../../api/schema'
import type { Pipeline } from '../../api/types'
import { ErrorBox, Modal } from '../../components/ui'
import { Button } from '@/components/ui/button'

type Result = components['schemas']['LeadImportResult']

/** Eski bazani Excel'dan yuklash (faqat ROP): avval tekshirish, keyin yuklash. */
export function LeadImportDialog({ pipeline, onClose }: { pipeline?: Pipeline; onClose: () => void }) {
  const qc = useQueryClient()
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const run = useMutation({
    mutationFn: async (dry: boolean) => {
      const fd = new FormData()
      fd.append('file', file!)
      fd.append('dry_run', dry ? 'true' : 'false')
      if (pipeline) fd.append('pipeline', String(pipeline.id))
      try {
        return await api<Result>('/leads/import/', { method: 'POST', body: fd })
      } catch (e) {
        // Qator xatolari 400 bilan keladi — natija sifatida ko'rsatamiz.
        if (e instanceof ApiError && e.data && typeof e.data === 'object' && 'errors' in e.data) return e.data as Result
        throw e
      }
    },
    onSuccess: (r) => {
      setResult(r)
      if (!r.dry_run && !r.errors.length) qc.invalidateQueries({ queryKey: ['leads'] })
    },
  })
  const done = result && !result.dry_run && !result.errors.length

  return (
    <Modal title="Lidlarni Excel'dan yuklash" onClose={onClose}>
      <div className="space-y-4 text-sm">
        {pipeline && <p>Lidlar <span className="font-medium">«{pipeline.name}»</span> voronkasiga yuklanadi.</p>}
        <ol className="list-decimal space-y-1 pl-6 text-xs text-muted">
          <li>Namuna faylni yuklab oling — unda qo'shimcha maydonlar ustunlari ham bor.</li>
          <li>To'ldirib, «Tekshirish» bosing: xatolar va bazada bor raqamlar ko'rsatiladi.</li>
          <li>Xato bo'lmasa «Yuklash». Bazada bor raqamlar o'tkazib yuboriladi.</li>
        </ol>
        <p className="rounded-lg bg-panel-2 px-4 py-2 text-xs text-muted">
          Import avtomatik taqsimlash va vazifa qo'ymaydi. Mas'ul ustuni bo'sh lidlarni keyin ro'yxatda belgilab, «Mas'ul operatorni almashtirish» bilan biriktiring.
        </p>
        <Button variant="outline" onClick={() => downloadFile('/leads/import-template/')}>
          <Download size={16} /> Namuna faylni yuklab olish
        </Button>
        <Input type="file" accept=".xlsx" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null) }} className="cursor-pointer pt-1.5" aria-label="Excel fayl" />
        {result && (
          <div className={`rounded-lg p-4 ${result.errors.length ? 'bg-danger/10' : 'bg-success/12'}`} aria-live="polite">
            <div className="font-medium">
              {result.dry_run ? 'Tekshiruv' : 'Yuklandi'}: {result.total_rows} qator · {result.dry_run ? 'yuklanadi' : 'yangi'} {result.created} · o'tkazib yuboriladi {result.skipped.length}
            </div>
            {result.errors.length > 0 && (
              <>
                <div className="mt-2 text-xs font-medium text-danger-text">Xatolar ({result.errors.length}) — tuzatmaguncha hech narsa yuklanmaydi:</div>
                <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-6 text-xs text-danger-text">
                  {result.errors.map((e, i) => <li key={i}>{e.row}-qator: {e.error}</li>)}
                </ul>
              </>
            )}
            {result.skipped.length > 0 && (
              <details className="mt-2 text-xs">
                <summary className="cursor-pointer text-muted">O'tkazib yuboriladigan raqamlar ({result.skipped.length})</summary>
                <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-6 text-muted">
                  {result.skipped.map((s, i) => <li key={i}>{s.row}-qator: {s.phone} — {s.reason}</li>)}
                </ul>
              </details>
            )}
          </div>
        )}
        {run.isError && <ErrorBox error={run.error} />}
        <div className="flex justify-end gap-2">
          {done ? (
            <Button  onClick={onClose}>Yopish</Button>
          ) : (
            <>
              <Button variant="outline" disabled={!file || run.isPending} onClick={() => run.mutate(true)}>
                {run.isPending && run.variables ? 'Tekshirilmoqda…' : 'Tekshirish'}
              </Button>
              <Button
 
                disabled={!file || run.isPending || !result?.dry_run || result.errors.length > 0 || !result.created}
                onClick={() => run.mutate(false)}
                title="Avval tekshiring"
              >
                {run.isPending && !run.variables ? 'Yuklanmoqda…' : 'Yuklash'}
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}
