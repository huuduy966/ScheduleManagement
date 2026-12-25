import {
  CalendarDays,
  FileText,
  Users,
  RefreshCw,
  Plus,
  Settings,
  ChevronRight,
  Orbit,
  X,
} from 'lucide-react'
import { AstralSky } from '../astral/AstralSky'
import { Button, Checkbox, IconButton } from '../ui/Controls'
import type { CalendarItem } from '../../features/calendar/calendarLayout'
import { palette } from '../../mocks/fixtures'
import { useSession } from '../../features/auth/SessionProvider'
import { useNavigate } from 'react-router'
import { MiniCalendar } from '../../features/calendar/MiniCalendar'
import { timeLabel, type Calendar } from '../../features/calendar/useCalendar'
import css from './sidebar.module.css'

type Props = { calendar: Calendar; close?: () => void; show: (name: string | CalendarItem) => void }
export function Sidebar({ calendar: c, close, show }: Props) {
  const { next, now } = c
  const { user } = useSession()
  const calendars = c.db.calendars(c.user)
  const navigate = useNavigate()
  return (
    <aside className={css.sidebar}>
      <AstralSky minutes={now} name={user.hoTen.split(' ').at(-1)!} />
      <div className={css.scroll}>
        <div className={css.create}>
          <Button primary onClick={() => show('Tạo mới')}>
            <Plus size={17} />
            Tạo mới <kbd>N</kbd>
          </Button>
          {close && (
            <IconButton label="Đóng thanh bên" onClick={close}>
              <X size={18} />
            </IconButton>
          )}
        </div>
        <nav>
          <button
            aria-current="page"
            onClick={() => {
              c.setView('Tuần')
              close?.()
            }}
          >
            <CalendarDays />
            Lịch trình
          </button>
          <button onClick={() => show('Ghi chú')}>
            <FileText />
            Ghi chú
          </button>
          <button onClick={() => show('Nhóm của tôi')}>
            <Users />
            Nhóm của tôi
          </button>
          <button onClick={() => show('Đồng bộ')}>
            <RefreshCw />
            Đồng bộ
          </button>
        </nav>
        <MiniCalendar calendar={c} />
        <div className={css.filters}>
          <div>
            Lịch của tôi{' '}
            <IconButton label="Thêm lịch" onClick={() => show('Thêm lịch')}>
              <Plus size={15} />
            </IconButton>
          </div>
          {calendars
            .filter(
              (g) =>
                g.maNhom === null ||
                c.db.canManage(c.user, g.maNhom) ||
                c.db.member(c.user, g.maNhom),
            )
            .map((item) => (
              <div key={item.name} data-color={palette(item.maNhom)}>
                <Checkbox
                  label={item.name}
                  checked={!c.hidden.includes(item.maNhom)}
                  onChange={() => c.toggle(item.maNhom)}
                />
              </div>
            ))}
        </div>
        {next && (
          <button className={css.upcoming} onClick={() => show(next)}>
            <span>
              <Orbit size={18} /> Sắp diễn ra · {next.start - now} phút
            </span>
            <strong>{next.tieuDe}</strong>
            {timeLabel(next)}
            <ChevronRight size={16} />
          </button>
        )}
      </div>
      <footer>
        <span>
          {user.hoTen
            .split(/\s+/)
            .slice(-2)
            .map((word) => word[0])
            .join('')
            .toUpperCase()}
        </span>
        <div>
          <button onClick={() => navigate('/profile')} aria-label="Hồ sơ">
            {user.hoTen}
          </button>
          <small>{c.user === 101 ? 'Sinh viên · ĐH KHTN' : 'Dữ liệu mẫu'}</small>
        </div>
        <IconButton label="Cài đặt" onClick={() => show('Cài đặt')}>
          <Settings size={16} />
        </IconButton>
      </footer>
    </aside>
  )
}
