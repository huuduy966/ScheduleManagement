import { createPortal } from 'react-dom'
import { ChevronRight, Orbit, Plus } from 'lucide-react'
import { useShell } from '../../components/layout/AppShell'
import { Button, Checkbox, IconButton } from '../../components/ui/Controls'
import type { CalendarItem } from './calendarLayout'
import { palette } from '../../mocks/fixtures'
import { MiniCalendar } from './MiniCalendar'
import { timeLabel, type Calendar } from './useCalendar'
import css from '../../components/layout/sidebar.module.css'

type Props = { calendar: Calendar; show: (name: string | CalendarItem) => void }

export function CalendarSidebar({ calendar: c, show }: Props) {
  const { action, tools, open } = useShell()
  const { next, now } = c
  return (
    <>
      {open &&
        action &&
        createPortal(
          <Button primary onClick={() => show('Tạo mới')}>
            Tạo mới
          </Button>,
          action,
        )}
      {tools &&
        createPortal(
          <>
            <MiniCalendar calendar={c} />
            <div className={css.filters}>
              <div>
                Lịch của tôi{' '}
                <IconButton label="Thêm lịch" onClick={() => show('Thêm lịch')}>
                  <Plus size={15} />
                </IconButton>
              </div>
              {c.calendars
                .filter((g) => c.canShowInSidebar(g.maNhom))
                .map((item) => (
                  <div key={String(item.maNhom ?? 'personal')} data-color={palette(item.maNhom)}>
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
          </>,
          tools,
        )}
    </>
  )
}
