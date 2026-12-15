import { Input } from '@/components/ui/input'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useState } from 'react'
import { api, ApiError, downloadFile } from '../../api/client'
import type { ImportResult } from '../../api/types'
import { ErrorBox, Modal } from '../../components/ui'
import { Button } from '@/components/ui/button'

/** Excel import: avval tekshirish (dry_run), keyin yuklash. */
export function ImportDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const run = useMutation({
    mutationFn: async (dry: boolean) => {
      const fd = new FormData()
      fd.append('file', file!)
      fd.append('dry_run', dry ? 'true' : 'false')
      try {
        return await api<ImportResult>('/realty/import/', { method: 'POST', body: fd })
      } catch (e) {
        // Xatolar ro'yxati 400 bilan keladi — natija sifatida ko'rsatamiz.
        if (e instanceof ApiError && e.data && typeof e.data === 'object' && 'errors' in e.data) return e.data as ImportResult
        throw e
      }
    },
    onSuccess: (r) => {
      setResult(r)
      if (!r.dry_run && !r.errors.length) ['chessboard', 'buildings', 'projects'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
    },
  })

  return (
    <Modal title="Excel'dan yuklash" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <Button variant="outline" onClick={() => downloadFile('/realty/import-template/')}>
          <Download size={16} /> Namuna faylni yuklab olish
        </Button>
        <Input type="file" accept=".xlsx" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null) }} className="cursor-pointer pt-1.5" />
        {result && (
          <div className={`rounded-lg p-4 ${result.errors.length ? 'bg-danger/10' : 'bg-success/12'}`}>
            <div className="font-medium">
              {result.dry_run ? 'Tekshiruv' : 'Yuklandi'}: {result.total_rows} qator · yangi {result.created} · yangilangan {result.updated}
            </div>
            {result.errors.length > 0 && (
              <ul className="mt-2 max-h-40 list-disc overflow-y-auto pl-6 text-xs text-danger-text">
                {result.errors.map((e, i) => (
                  <li key={i}>{Object.entries(e as Record<string, unknown>).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(', ')}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {run.isError && <ErrorBox error={run.error} />}
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={!file || run.isPending} onClick={() => run.mutate(true)}>Tekshirish</Button>
          <Button
 
            disabled={!file || run.isPending || !result?.dry_run || result.errors.length > 0}
            onClick={() => run.mutate(false)}
            title="Avval tekshiring"
          >
            Yuklash
          </Button>
        </div>
      </div>
    </Modal>
  )
}
