import { Play } from 'lucide-react'
import { useState } from 'react'
import { fetchRecording } from '../api/deals'
import { Button } from '@/components/ui/button'

/** Yozuvni tinglash: havola faqat bosilganda so'raladi (ruxsat serverda tekshiriladi). */
export function CallRecording({ callId }: { callId: number }) {
  const [url, setUrl] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function play() {
    setLoading(true)
    setErr(null)
    try {
      setUrl((await fetchRecording(callId)).url)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Yozuv topilmadi')
    } finally {
      setLoading(false)
    }
  }

  if (url) return <audio className="h-10 w-full min-w-56" src={url} controls autoPlay />
  return (
    <span className="inline-flex items-center gap-2">
      <Button variant="ghost" className="size-10 shrink-0 p-0" onClick={play} disabled={loading} title="Yozuvni tinglash" aria-label="Yozuvni tinglash">
        <Play size={16} />
      </Button>
      {err && <span className="text-xs text-danger-text">{err}</span>}
    </span>
  )
}
