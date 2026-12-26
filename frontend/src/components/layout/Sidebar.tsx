import { useRef, useLayoutEffect, type Ref } from 'react'
import { CalendarDays, FileText, Users, RefreshCw, Settings, X } from 'lucide-react'
import { NavLink, useLocation } from 'react-router'
import { AstralSky } from '../astral/AstralSky'
import { IconButton } from '../ui/Controls'
import { useSession } from '../../features/auth/SessionProvider'
import css from './sidebar.module.css'

const links = [
  ['/', 'Lịch trình', CalendarDays],
  ['/notes', 'Ghi chú', FileText],
  ['/groups', 'Nhóm của tôi', Users],
  ['/sync', 'Đồng bộ', RefreshCw],
] as const
type Props = {
  minutes: number
  actionRef: Ref<HTMLDivElement>
  toolsRef: Ref<HTMLDivElement>
  close?: () => void
  settings: () => void
}
export function Sidebar({ minutes, actionRef, toolsRef, close, settings }: Props) {
  const { user, mode } = useSession()
  const { pathname } = useLocation()
  const scroll = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0
  }, [pathname])
  const fullName = user?.hoTen ?? ''
  const firstName = fullName.split(' ').at(-1) || 'bạn'
  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()

  return (
    <aside className={css.sidebar}>
      <AstralSky minutes={minutes} name={firstName} />
      <div className={css.scroll} ref={scroll}>
        <div className={css.create}>
          <div className={css.action} ref={actionRef} />
          {close && (
            <IconButton label="Đóng thanh bên" onClick={close}>
              <X size={18} />
            </IconButton>
          )}
        </div>
        <nav aria-label="Điều hướng chính">
          {links.map(([url, label, Icon]) => (
            <NavLink key={url} to={url} end={url === '/'} onClick={close}>
              <Icon />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className={css.tools} ref={toolsRef} />
      </div>
      <footer>
        <NavLink to="/profile" aria-label="Hồ sơ" onClick={close}>
          <span>{initials}</span>
          <div>
            <strong>{fullName}</strong>
            {mode === 'api' ? (
              <small>{user?.email}</small>
            ) : (
              user?.maND === 101 && <small>Sinh viên · ĐH KHTN</small>
            )}
          </div>
        </NavLink>
        <IconButton label="Cài đặt" onClick={settings}>
          <Settings size={16} />
        </IconButton>
      </footer>
    </aside>
  )
}
