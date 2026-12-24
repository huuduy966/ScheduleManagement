import {
  Moon,
  Sun,
  PanelLeftOpen,
  PanelLeftClose,
  ChevronLeft,
  ChevronRight,
  Search,
} from 'lucide-react'
import { IconButton, SegmentedControl } from '../ui/Controls'
import { monthTitle, views, type Calendar } from '../../features/calendar/useCalendar'
import { today } from '../../mocks/fixtures'
import { useTheme } from '../../hooks/useTheme'
import css from './toolbar.module.css'

type Props = { calendar: Calendar; toggle: () => void; expanded: boolean; search: () => void }
export function Toolbar({ calendar: c, toggle, expanded, search }: Props) {
  const { theme, toggleTheme } = useTheme()
  return (
    <header className={css.toolbar}>
      <IconButton label="Thanh bên" aria-expanded={expanded} onClick={toggle}>
        {expanded ? <PanelLeftClose /> : <PanelLeftOpen />}
      </IconButton>
      <div className={css.stamp}>
        <span>THG {c.date.getMonth() + 1}</span>
        {c.date.getDate()}
      </div>
      <div className={css.heading}>
        <h1>{monthTitle(c.date)}</h1>
        <p>{c.period}</p>
      </div>
      <small>Dữ liệu mẫu</small>
      <div className={css.search}>
        <IconButton label="Tìm kiếm" onClick={search}>
          <Search />
        </IconButton>
      </div>
      <div className={css.nav}>
        <button aria-label="Kỳ trước" onClick={() => c.step(-1)}>
          <ChevronLeft />
        </button>
        <button onClick={() => c.setDate(today)}>Hôm nay</button>
        <button aria-label="Kỳ sau" onClick={() => c.step(1)}>
          <ChevronRight />
        </button>
      </div>
      <SegmentedControl label="Chế độ xem" options={views} value={c.view} onChange={c.setView} />
      <div className={css.theme}>
        <IconButton label="Đổi sáng tối" onClick={toggleTheme}>
          {theme === 'light' ? <Moon /> : <Sun />}
        </IconButton>
      </div>
    </header>
  )
}
