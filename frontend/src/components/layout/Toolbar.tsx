import type { ReactNode } from 'react'
import {
  PanelLeftOpen,
  PanelLeftClose,
  ChevronLeft,
  ChevronRight,
  Search,
  Plus,
} from 'lucide-react'
import { IconButton, SegmentedControl } from '../ui/Controls'
import { ThemeToggle } from '../ui/ThemeToggle'
import { monthTitle, views, type Calendar } from '../../features/calendar/useCalendar'
import { useShell } from './AppShell'
import { SettingsDialog } from './SettingsDialog'
import css from './toolbar.module.css'

type Props =
  | {
      title: string
      children?: ReactNode
      calendar?: never
      search?: never
      help?: never
      create?: never
    }
  | {
      title?: never
      children?: never
      calendar: Calendar
      search: () => void
      help: () => void
      create: () => void
    }
export function Toolbar({ calendar: c, title, search, help, create, children }: Props) {
  const { toggle, open, settings } = useShell()
  return (
    <>
      <header className={css.toolbar} data-calendar={!!c}>
        <IconButton data-focus-fallback label="Thanh bên" aria-expanded={open} onClick={toggle}>
          {open ? <PanelLeftClose /> : <PanelLeftOpen />}
        </IconButton>
        {c ? (
          <>
            <div className={css.stamp}>
              <span>THG {c.date.getMonth() + 1}</span>
              {c.date.getDate()}
            </div>
            <div className={css.heading}>
              <h1 tabIndex={-1}>{monthTitle(c.date)}</h1>
              <p key={c.period}>{c.period}</p>
            </div>

            {!open && (
              <IconButton label="Tạo mới" onClick={create}>
                <Plus />
              </IconButton>
            )}
            <div className={css.search}>
              <IconButton label="Tìm kiếm" onClick={search}>
                <Search />
              </IconButton>
            </div>
            <div className={css.nav}>
              <button aria-label="Kỳ trước" onClick={() => c.step(-1)}>
                <ChevronLeft />
              </button>
              <button onClick={() => c.setDate(c.today)}>Hôm nay</button>
              <button aria-label="Kỳ sau" onClick={() => c.step(1)}>
                <ChevronRight />
              </button>
            </div>
            <SegmentedControl
              label="Chế độ xem"
              options={views}
              value={c.view}
              onChange={c.setView}
            />
          </>
        ) : (
          <h1 className={css.title} tabIndex={-1}>
            {title}
          </h1>
        )}
        {children}
        <div className={css.theme}>
          <ThemeToggle />
        </div>
      </header>
      {settings && <SettingsDialog calendar={c} help={help} />}
    </>
  )
}
