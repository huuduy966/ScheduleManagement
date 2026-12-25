import { Routes, Route, Navigate, useLocation } from 'react-router'
import { useSession } from './features/auth/SessionProvider'
import CalendarPage from './pages/CalendarPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ProfilePage from './pages/ProfilePage'
import NotesPage from './pages/NotesPage'
import GroupsPage from './pages/GroupsPage'
import SyncPage from './pages/SyncPage'
export default function AppRoutes() {
  const { id, permissions } = useSession()
  const { pathname, search } = useLocation()
  if ((import.meta.env.VITE_DATA_SOURCE || 'mock') !== 'mock')
    return <p role="alert">Bản thử chỉ hỗ trợ VITE_DATA_SOURCE=mock. Chưa thể đọc dữ liệu thật.</p>
  if (pathname === '/login') return <LoginPage />
  if (pathname === '/register') return <RegisterPage />
  if (!id) return <Navigate to="/login" replace state={{ from: pathname + search }} />
  return (
    <Routes key={id + '/' + permissions + pathname}>
      <Route path="/" element={<CalendarPage />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/notes" element={<NotesPage />} />
      <Route path="/groups/:maNhom?" element={<GroupsPage />} />
      <Route path="/sync" element={<SyncPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
