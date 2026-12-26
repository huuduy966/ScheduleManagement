import { Routes, Route, Navigate, useLocation } from 'react-router'
import { useSession } from './features/auth/SessionProvider'
import { AppShell } from './components/layout/AppShell'
import CalendarPage from './pages/CalendarPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ProfilePage from './pages/ProfilePage'
import NotesPage from './pages/NotesPage'
import GroupsPage from './pages/GroupsPage'
import SyncPage from './pages/SyncPage'
import GoogleCallback, { googleCompletePath } from './features/sync/GoogleCallback'

export default function AppRoutes() {
  const { id, permissions, invalidSource, mode } = useSession()
  const { pathname, search, hash } = useLocation()
  if (mode === 'api' && pathname === googleCompletePath)
    return <GoogleCallback search={hash.slice(1)} />
  const params = new URLSearchParams(search)
  if (
    mode === 'api' &&
    (pathname === '/sync' || pathname === '/profile') &&
    (params.has('code') || params.has('error'))
  )
    return <GoogleCallback search={search} />
  if (invalidSource)
    return (
      <p role="alert">
        Giá trị VITE_DATA_SOURCE không hợp lệ. Chỉ chấp nhận &quot;mock&quot; hoặc &quot;api&quot;.
      </p>
    )
  if (pathname === '/login') return <LoginPage />
  if (pathname === '/register') return <RegisterPage />
  if (!id) return <Navigate to="/login" replace state={{ from: pathname + search }} />
  return (
    <Routes>
      <Route element={<AppShell key={id + '/' + permissions} />}>
        <Route path="/" element={<CalendarPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/notes" element={<NotesPage />} />
        <Route path="/groups/:maNhom?" element={<GroupsPage key={pathname} />} />
        <Route path="/sync" element={<SyncPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
