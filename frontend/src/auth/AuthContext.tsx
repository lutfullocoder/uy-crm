import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { api, tokens } from '../api/client'
import type { Role, User } from '../api/types'

interface AuthValue {
  user: User | null
  loading: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => void
  hasRole: (...roles: Role[]) => boolean
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [hasToken, setHasToken] = useState(() => !!tokens.access)
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api<User>('/auth/me/'),
    enabled: hasToken,
    retry: false,
    staleTime: 10 * 60_000,
  })

  const login = useCallback(
    async (username: string, password: string) => {
      const data = await api<{ access: string; refresh: string }>('/auth/login/', {
        method: 'POST',
        body: { username, password },
        auth: false,
      })
      tokens.set(data.access, data.refresh)
      // Oldingi foydalanuvchining keshini tozalaymiz, lekin 'me' kuzatuvchisini uzmaymiz.
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
      await qc.fetchQuery({ queryKey: ['me'], queryFn: () => api<User>('/auth/me/'), staleTime: 0 })
      setHasToken(true)
    },
    [qc],
  )

  const logout = useCallback(() => {
    tokens.clear()
    qc.clear()
    location.assign('/login')
  }, [qc])

  const value = useMemo<AuthValue>(() => {
    const user = hasToken ? (me.data ?? null) : null
    return {
      user,
      loading: hasToken && me.isPending,
      login,
      logout,
      hasRole: (...roles) => !!user?.role && roles.includes(user.role),
    }
  }, [hasToken, me.data, me.isPending, login, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// oxlint-disable-next-line react/only-export-components
export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth AuthProvider ichida ishlatilsin')
  return ctx
}
