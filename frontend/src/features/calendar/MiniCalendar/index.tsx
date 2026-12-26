import { composing } from '../useCalendarShortcuts'
import { useLayoutEffect, useRef } from 'react'
import { format, isSameDay, isSameMonth, addMonths, addDays } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { monthDays, monthTitle, type Calendar } from '../useCalendar'
import { onDay } from '../calendarLayout'
import { palette } from '../../../mocks/fixtures'
import css from './mini.module.css'

export function MiniCalendar({ calendar: c }: { calendar: Calendar }) {
  const container = useRef<HTMLDivElement>(null)
  const days = monthDays(c.date)
  const moving = useRef(false)
  useLayoutEffect(() => {
    if (!moving.current) return
    moving.current = false
    container.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()
  }, [c.date])
  function move(delta: number) {
    moving.current = true
    c.setDate(addDays(c.date, delta))
  }
  return (
    <section className={css.mini} aria-label="Lịch nhỏ">
      <div className={css.title}>
        <strong>{monthTitle(c.date)}</strong>
        <button aria-label="Tháng trước" onClick={() => c.setDate(addMonths(c.date, -1))}>
          <ChevronLeft size={14} />
        </button>
        <button aria-label="Tháng sau" onClick={() => c.setDate(addMonths(c.date, 1))}>
          <ChevronRight size={14} />
        </button>
      </div>
      <div ref={container} className={css.days}>
        {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((day) => (
          <small key={day}>{day}</small>
        ))}
        {days.map((day, i) => {
          const chosen = isSameDay(day, c.date)
          const marks = [
            ...new Set(c.visible.filter((e) => onDay(e, day)).map((e) => palette(e.maNhom))),
          ]
          return (
            <button
              key={i}
              aria-label={format(day, 'dd/MM/yyyy')}
              aria-pressed={chosen}
              aria-current={isSameDay(day, c.today) ? 'date' : undefined}
              tabIndex={chosen ? 0 : -1}
              data-week={c.week.some((d) => isSameDay(d, day))}
              data-outside={!isSameMonth(day, c.date)}
              onKeyDown={(e) => {
                if (composing(e.nativeEvent) || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey)
                  return
                const step: Record<string, number> = {
                  ArrowRight: 1,
                  ArrowLeft: -1,
                  ArrowUp: -7,
                  ArrowDown: 7,
                }
                if (step[e.key]) {
                  e.preventDefault()
                  move(step[e.key])
                }
              }}
              onClick={() => c.setDate(day)}
            >
              <span>{day.getDate()}</span>
              {!chosen && (
                <i>
                  {marks.map((color) => (
                    <b key={color} data-color={color} />
                  ))}
                </i>
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}
