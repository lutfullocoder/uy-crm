import { PhoneIncoming, PhoneMissed, PhoneOutgoing, Play } from 'lucide-react'
import { useState } from 'react'
import { fetchRecording, useCalls } from '../../api/deals'
import type { Call } from '../../api/types'
import { Empty } from '../../components/ui'
import { dateTime } from '../../lib/format'

function dur(s: number) {
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`
}

function CallRow({ c }: { c: Call }) {
  const [url, setUrl] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const missed = c.status === 'missed'
  const Icon = missed ? PhoneMissed : c.direction === 'inbound' ? PhoneIncoming : PhoneOutgoing

  async function play() {
    setLoading(true)
    setErr(null)
    try {
      setUrl((await fetchRecording(c.id)).url)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Yozuv topilmadi')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="py-2 text-sm">
      <div className="flex items-center gap-2">
        <Icon size={16} className={missed ? 'text-danger-text' : 'text-success-text'} />
        <div className="min-w-0 flex-1">
          <div className="font-medium">
            {c.direction === 'inbound' ? 'Kiruvchi' : 'Chiquvchi'}
            {missed ? ' · javobsiz' : c.talk_seconds ? ` · ${dur(c.talk_seconds)}` : ''}
          </div>
          <div className="text-xs text-muted">
            {c.user_name || c.extension || '—'} · {dateTime(c.started_at)}
          </div>
        </div>
        {c.has_recording && !url && (
          <button className="btn-ghost p-2" onClick={play} disabled={loading} title="Yozuvni tinglash" aria-label="Yozuvni tinglash">
            <Play size={16} />
          </button>
        )}
      </div>
      {url && <audio className="mt-2 w-full" src={url} controls autoPlay />}
      {err && <div className="mt-1 text-xs text-danger-text">{err}</div>}
    </div>
  )
}

export function CallsCard({ leadId }: { leadId: number }) {
  const q = useCalls(leadId)
  const calls = q.data?.results ?? []
  return (
    <div className="card p-4">
      <h3 className="mb-1 text-sm font-semibold">
        Qo'ng'iroqlar {q.data && <span className="font-normal text-muted">({q.data.count})</span>}
      </h3>
      <div className="divide-y divide-line">
        {calls.slice(0, 10).map((c) => (
          <CallRow key={c.id} c={c} />
        ))}
      </div>
      {q.data && !calls.length && <Empty hint="Sarlavhadagi «Qo'ng'iroq» tugmasi bilan qo'ng'iroq qiling.">Qo'ng'iroq yo'q</Empty>}
    </div>
  )
}
