import type { ReactNode } from 'react'
import { createBrowserRouter, Navigate, Route, RouterProvider, Routes, useLocation } from 'react-router'
import type { Role } from './api/types'
import { useAuth } from './auth/AuthContext'
import { Layout } from './components/Layout'
import { PageLoader } from './components/ui'
import { CalendarPage } from './pages/CalendarPage'
import { ChatPage } from './pages/ChatPage'
import { CallsPage } from './pages/CallsPage'
import { ClientsPage } from './pages/ClientsPage'
import { ContractsPage } from './pages/ContractsPage'
import { DashboardPage } from './pages/DashboardPage'
import { LeadPage } from './pages/LeadPage'
import { LeadsPage } from './pages/LeadsPage'
import { LoginPage } from './pages/LoginPage'
import { PaymentsPage } from './pages/PaymentsPage'
import { ReportsPage } from './pages/ReportsPage'
import { RealtyPage } from './pages/RealtyPage'
import { SettingsPage } from './pages/SettingsPage'
import { TasksPage } from './pages/TasksPage'

/** TZ: Uchrashuvlar, Shartnomalar, To'lovlar — faqat ofis menejeri va ROP. */
const SELLERS: Role[] = ['office_manager', 'rop']

function RequireAuth({ children, roles }: { children: ReactNode; roles?: Role[] }) {
  const { user, loading, hasRole } = useAuth()
  const loc = useLocation()
  if (loading) return <PageLoader />
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />
  if (roles && !hasRole(...roles)) return <Navigate to="/" replace />
  return children
}

function AppRoutes() {
  return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <RequireAuth>
              <Layout />
            </RequireAuth>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="leads" element={<LeadsPage />} />
          <Route path="leads/:id" element={<LeadPage />} />
          <Route path="tasks" element={<TasksPage />} />
          <Route
            path="calendar"
            element={
              <RequireAuth roles={SELLERS}>
                <CalendarPage />
              </RequireAuth>
            }
          />
          <Route path="realty" element={<RealtyPage />} />
          <Route
            path="contracts"
            element={
              <RequireAuth roles={SELLERS}>
                <ContractsPage />
              </RequireAuth>
            }
          />
          <Route
            path="payments"
            element={
              <RequireAuth roles={SELLERS}>
                <PaymentsPage />
              </RequireAuth>
            }
          />
          <Route path="calls" element={<CallsPage />} />
          <Route path="clients" element={<ClientsPage />} />
          <Route path="chat" element={<ChatPage />} />
          <Route
            path="reports"
            element={
              <RequireAuth roles={['rop']}>
                <ReportsPage />
              </RequireAuth>
            }
          />
          <Route
            path="settings"
            element={
              <RequireAuth roles={['rop']}>
                <SettingsPage />
              </RequireAuth>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
  )
}

// Data router — `useBlocker` (saqlanmagan o'zgarish ogohlantirishi) faqat shu bilan ishlaydi. Route'lar o'zgarmadi.
const router = createBrowserRouter([{ path: '*', element: <AppRoutes /> }])

export function App() {
  return <RouterProvider router={router} />
}
