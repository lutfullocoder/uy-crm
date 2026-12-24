import { Eye, EyeOff, Snowflake } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { Snow } from '../components/Snow'
import { ErrorBox } from '../components/ui'
import { armWinterIntro, toggleWinter, useWinter } from '../lib/winter'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

export function LoginPage() {
  const { user, login } = useAuth()
  const winter = useWinter()
  const nav = useNavigate()
  const loc = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  if (user) return <Navigate to="/" replace />

  const from = (loc.state as { from?: string } | null)?.from ?? '/'

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      armWinterIntro()
      await login(username.trim(), password)
      nav(from, { replace: true })
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-chrome p-4">
      {winter.on && <Snow preset="login" className="fixed inset-0" />}
      {winter.available && (
        <Button type="button" variant="ghost" size="icon-sm" className="fixed top-3 right-3" onClick={toggleWinter} aria-label="Qish kayfiyati" title="Qish kayfiyati" aria-pressed={winter.on}>
          <Snowflake className={winter.on ? 'text-primary-text' : 'text-muted'} />
        </Button>
      )}
      <div className="relative mb-6 flex flex-col items-center gap-3 text-center">
        <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-base font-semibold text-white shadow-sm shadow-[inset_0_1px_0_rgb(255_255_255/0.2)]" aria-hidden>U</div>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Uy CRM ga kirish</h1>
          <p className="mt-1 text-sm text-muted">Login va parolingizni kiriting</p>
        </div>
      </div>
      <Card asChild><form onSubmit={submit} className="relative w-full max-w-sm space-y-4 p-6">
        {error !== null && <ErrorBox error={error} />}
        <div>
          <Label className="mb-1.5" htmlFor="username">Login</Label>
          <Input
            id="username"
            autoComplete="username"
            autoFocus
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </div>
        <div>
          <Label className="mb-1.5" htmlFor="password">Parol</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              className="pr-10 max-md:h-11"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-1/2 right-0.5 -translate-y-1/2 max-md:top-0 max-md:translate-y-0"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Parolni yashirish' : "Parolni ko'rsatish"}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </Button>
          </div>
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? 'Kirilmoqda…' : 'Kirish'}
        </Button>
      </form></Card>
    </div>
  )
}
