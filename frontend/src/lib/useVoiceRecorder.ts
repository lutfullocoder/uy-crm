import { useEffect, useState } from 'react'

/** Brauzerda ovoz yozish (MediaRecorder). Tugagach File qaytaradi. */
export function useVoiceRecorder(onDone: (f: File) => void) {
  const [rec, setRec] = useState<MediaRecorder | null>(null)
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const supported = typeof window !== 'undefined' && 'MediaRecorder' in window && !!navigator.mediaDevices?.getUserMedia

  useEffect(() => {
    if (!rec) return
    const t = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [rec])

  async function start() {
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const r = new MediaRecorder(stream)
      const chunks: Blob[] = []
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const type = r.mimeType || 'audio/webm'
        const ext = type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'm4a' : 'webm'
        if (chunks.length) onDone(new File(chunks, `ovozli-xabar.${ext}`, { type }))
        setRec(null)
      }
      r.start()
      setSeconds(0)
      setRec(r)
    } catch {
      setError("Mikrofonga ruxsat berilmadi")
    }
  }

  return { supported, recording: !!rec, seconds, error, start, stop: () => rec?.stop() }
}
