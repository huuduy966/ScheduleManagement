import { type ReactNode, useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { CalendarDays, FileText, Users, RefreshCw, UserRound, Moon, Sun, Orbit } from 'lucide-react'
import { useTheme } from '../../hooks/useTheme'
import { getDataSource } from '../../services'
import { Button, IconButton } from '../ui/Controls'
import { Dialog } from '../ui/Feedback'
import css from './workspace.module.css'
export { css }
const links = [
  ['/', 'Lịch trình', CalendarDays],
  ['/notes', 'Ghi chú', FileText],
  ['/groups', 'Nhóm của tôi', Users],
  ['/sync', 'Đồng bộ', RefreshCw],
  ['/profile', 'Hồ sơ', UserRound],
] as const
export function Workspace({
  title,
  children,
  guest = false,
}: {
  title: string
  children: ReactNode
  guest?: boolean
}) {
  const { theme, toggleTheme } = useTheme()
  const { pathname } = useLocation()
  return (
    <div className={css.sky}>
      <header>
        <Link to="/" className={css.brand}>
          <Orbit /> Astral
        </Link>
        {!guest && (
          <nav>
            {links.map(([url, label, Icon]) => (
              <NavLink to={url} key={url}>
                <Icon size={17} />
                {label}
              </NavLink>
            ))}
          </nav>
        )}
        <IconButton label="Đổi sáng tối" onClick={toggleTheme}>
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
        </IconButton>
      </header>
      <main key={pathname} className={guest ? css.guest : ''}>
        <div className={css.hero}>
          <small>{getDataSource() === 'api' ? 'ASTRAL' : 'ASTRAL　 /　 DỮ LIỆU MẪU'}</small>
          <h1>{title}</h1>
          <i aria-hidden />
        </div>
        <LoadState>{children}</LoadState>
      </main>
    </div>
  )
}
function LoadState({ children }: { children: ReactNode }) {
  const [state, set] = useState(navigator.onLine ? 'loading' : 'error')
  useEffect(() => {
    const offline = () => set('error')
    window.addEventListener('offline', offline)
    const timer = setTimeout(() => set((prev) => (prev === 'loading' ? 'ready' : prev)), 120)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('offline', offline)
    }
  }, [])
  if (state === 'loading') return <p role="status">Đang tải…</p>
  if (state === 'error')
    return (
      <section role="alert">
        Mất kết nối. Kiểm tra mạng rồi thử lại.
        <Button
          onClick={() => {
            if (navigator.onLine) set('ready')
          }}
        >
          Thử lại
        </Button>
      </section>
    )
  return children
}
export function Confirm({
  title,
  close,
  accept,
  label = 'Xác nhận xóa',
}: {
  title: string
  close: () => void
  accept: () => void
  label?: string
}) {
  return (
    <Dialog label={title} onClose={close}>
      <div className={css.actions}>
        <Button data-initial onClick={close}>
          Hủy
        </Button>
        <Button
          primary
          onClick={() => {
            accept()
            close()
          }}
        >
          {label}
        </Button>
      </div>
    </Dialog>
  )
}
