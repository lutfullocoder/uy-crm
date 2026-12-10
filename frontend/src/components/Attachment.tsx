import { useQuery } from '@tanstack/react-query'
import { Download, Eye, FileText, Mic, Paperclip } from 'lucide-react'
import { useState } from 'react'
import { apiBlob, downloadFile } from '../api/client'
import { Button } from '@/components/ui/button'

/** Fayllar API orqali (JWT bilan) olinadi: oddiy <a href> sessiyasiz ochilmaydi. */
function useBlobUrl(path: string | null) {
  const q = useQuery({
    queryKey: ['blob', path],
    queryFn: async () => URL.createObjectURL((await apiBlob(path!.replace(/^\/api/, ''))).blob),
    enabled: !!path,
    staleTime: Infinity,
    gcTime: 5 * 60_000,
  })
  return q
}

export type AttachmentKind = 'image' | 'voice' | 'file' | string

/** Izoh yoki boshqa yozuvga biriktirilgan fayl: rasm — kichik ko'rinish, ovoz — pleyer, qolgani — yuklab olish. */
export function Attachment({ path, name, kind }: { path: string; name?: string | null; kind?: AttachmentKind }) {
  const label = name ?? 'Fayl'
  if (kind === 'image') return <ImagePreview path={path} name={label} />
  if (kind === 'voice') return <VoicePlayer path={path} />
  return <FileButton path={path} name={label} />
}

function ImagePreview({ path, name }: { path: string; name: string }) {
  const q = useBlobUrl(path)
  if (q.isError) return <FileButton path={path} name={name} />
  return (
    <a href={q.data} target="_blank" rel="noreferrer" className="mt-2 block w-fit" aria-label={`${name} — kattalashtirish`}>
      {q.data ? (
        <img src={q.data} alt={name} className="max-h-48 max-w-full rounded-lg border border-line object-contain" />
      ) : (
        <div className="h-24 w-32 animate-pulse rounded-lg bg-line" />
      )}
    </a>
  )
}

function VoicePlayer({ path }: { path: string }) {
  const [on, setOn] = useState(false)
  const q = useBlobUrl(on ? path : null)
  if (!on)
    return (
      <Button type="button" variant="outline" className="mt-2 h-10 text-xs" onClick={() => setOn(true)}>
        <Mic size={14} /> Ovozli xabarni tinglash
      </Button>
    )
  if (q.isError) return <div className="mt-2 text-xs text-danger-text">Ovozli xabar yuklanmadi</div>
  return q.data ? <audio className="mt-2 h-10 w-full max-w-sm" src={q.data} controls autoPlay /> : <div className="mt-2 h-10 w-64 animate-pulse rounded-lg bg-line" />
}

/** PDF / rasmni yangi oynada ko'rish (yuklab olmasdan). Oyna oldin ochiladi — brauzer bloklamasin. */
async function previewFile(path: string) {
  const win = window.open('', '_blank')
  try {
    const { blob } = await apiBlob(path.replace(/^\/api/, ''))
    const url = URL.createObjectURL(blob)
    if (win) win.location.href = url
    else window.open(url, '_blank')
  } catch {
    win?.close()
    throw new Error('Fayl ochilmadi')
  }
}

const PREVIEWABLE = /\.(pdf|png|jpe?g|webp|gif)$/i

export function FileButton({ path, name, icon = 'clip' }: { path: string; name: string; icon?: 'clip' | 'doc' }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(false)
  const Icon = icon === 'doc' ? FileText : Paperclip
  const canPreview = PREVIEWABLE.test(name)
  const button = (
    <button
      type="button"
      className="mt-1 inline-flex min-h-8 max-w-full items-center gap-1 text-left text-xs text-primary-text hover:underline disabled:opacity-60"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        setErr(false)
        try {
          await downloadFile(path.replace(/^\/api/, ''))
        } catch {
          setErr(true)
        } finally {
          setBusy(false)
        }
      }}
    >
      <Icon size={12} className="shrink-0" /> <span className="truncate">{name}</span>
      {busy ? <span className="text-muted">…</span> : <Download size={12} className="shrink-0 opacity-60" />}
      {err && <span className="text-danger-text">— yuklanmadi</span>}
    </button>
  )
  if (!canPreview) return button
  return (
    <span className="inline-flex max-w-full items-center gap-2">
      {button}
      <button type="button" className="mt-1 inline-flex min-h-8 items-center gap-1 text-xs text-muted hover:text-text"
        onClick={() => previewFile(path).catch(() => setErr(true))} aria-label={`${name} — ko'rish`}>
        <Eye size={12} /> Ko'rish
      </button>
    </span>
  )
}
