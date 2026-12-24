import { isSameDay, isSameMonth, isWeekend } from 'date-fns'
import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { today, now, palette, calendarName, type Sample } from '../../mocks/fixtures'
import { clock, monthDays, timeLabel, weekday, type Calendar } from './useCalendar'
import css from './grid.module.css'

type Props = { calendar: Calendar; show: (event: Sample) => void }
const firstHour = 7
const hours = Array.from({ length: 14 }, (_, i) => i + firstHour)

function DayHeading({ day, selected }: { day: Date; selected: boolean }) {
  return (
    <div className={css.label} data-active={selected}>
      {weekday(day)} <strong>{day.getDate()}</strong>
    </div>
  )
}
function Orbit() {
  return (
    <svg className={css.orbit} viewBox="0 0 1120 57" preserveAspectRatio="none" aria-hidden>
      <path
        d="M0 34 C120 55 1040 57 1120 37"
        stroke="currentColor"
        fill="none"
        strokeWidth=".6"
        opacity=".52"
      />
      {[119, 245, 363, 621, 770, 994].map((x, i) => (
        <circle key={x} cx={x} cy={[43, 46, 49, 50, 48, 45][i]} r="1.4" />
      ))}
      <circle cx="445" cy="50" r="5" opacity=".22" />
      <circle cx="445" cy="50" r="2" />
      <text x="190" y="18">
        ✦
      </text>
      <text x="364" y="36">
        ✦
      </text>
      <text x="700" y="19">
        ✦
      </text>
      <text x="960" y="42">
        ✦
      </text>
    </svg>
  )
}
function eventStyle(event: Sample, split: boolean) {
  if (event.allDay) return
  return {
    top: `calc(var(--hour-height) * ${event.start / 60 - firstHour})`,
    height: `calc(var(--hour-height) * ${(event.end - event.start) / 60} - 2px)`,
    left: split && event.lane === 1 ? 'calc(50% + 2px)' : undefined,
    right: split && event.lane === 0 ? 'calc(50% + 2px)' : undefined,
  }
}

export function SampleGrid({ calendar: c, show }: Props) {
  const days = c.view === 'Ngày' ? [c.date] : c.week
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = panel.current
    if (!el) return
    el.scrollLeft = 0
    if (c.view === 'Tuần' && el.scrollWidth > el.clientWidth) {
      const i = (c.date.getDay() + 6) % 7
      const axis = parseFloat(getComputedStyle(el).getPropertyValue('--axis-width'))
      el.scrollLeft = Math.max(
        0,
        axis + ((el.scrollWidth - axis) * (i + 0.5)) / 7 - el.clientWidth / 2,
      )
    }
  }, [c.view, c.date])
  const includesToday = days.some((d) => isSameDay(d, today))
  if (c.view === 'Tháng')
    return (
      <section aria-label="Lưới lịch" className={css.month}>
        {monthDays(c.date).map((day) => (
          <button
            key={day.getTime()}
            data-active={isSameDay(day, c.date)}
            data-outside={!isSameMonth(day, c.date)}
            onClick={() => {
              c.setDate(day)
              c.setView('Ngày')
            }}
          >
            {day.getDate()}
            <span>{weekday(day)}</span>
            {c.visible
              .filter((e) => isSameDay(day, e.date))
              .map((e) => (
                <small key={e.maSuKien} data-color={palette(e.maNhom)}>
                  {e.tieuDe}
                </small>
              ))}
          </button>
        ))}
      </section>
    )

  const hasAllDay = days.some((d) => c.visible.some((e) => e.allDay && isSameDay(d, e.date)))
  const style = {
    '--days': days.length,
    '--rows': hours.length,
    '--all-height': hasAllDay ? '51px' : '39px',
    '--now': now / 60 - firstHour,
  } as CSSProperties
  function card(event: Sample, split = false) {
    return (
      <button
        key={event.maSuKien}
        className={css.event}
        style={eventStyle(event, split)}
        aria-label={[event.tieuDe, calendarName(event.maNhom), timeLabel(event)].join(', ')}
        data-next={event === c.next}
        data-color={palette(event.maNhom)}
        data-split={split}
        onClick={() => show(event)}
      >
        <strong>{event.tieuDe}</strong>
        {!event.allDay && <span>{timeLabel(event)}</span>}
      </button>
    )
  }
  return (
    <section className={css.panel} ref={panel} aria-label="Lưới lịch">
      <div className={css.grid} style={style} data-week={c.view === 'Tuần'}>
        <div className={css.head}>
          <small>GMT+7</small>
          {days.map((d) => (
            <DayHeading key={d.getTime()} day={d} selected={isSameDay(d, c.date)} />
          ))}
          <Orbit />
        </div>
        <div className={css.all}>
          <div>Cả ngày</div>
          {days.map((day) => (
            <div
              key={day.getTime()}
              data-active={isSameDay(day, c.date)}
              data-weekend={isWeekend(day)}
            >
              {c.visible.filter((e) => e.allDay && isSameDay(day, e.date)).map((e) => card(e))}
            </div>
          ))}
        </div>
        <div className={css.body}>
          <div className={css.axis}>
            {hours.map((hour) => (
              <div key={hour}>
                {includesToday && hour === Math.floor(now / 60) ? null : clock(hour * 60)}
              </div>
            ))}
          </div>
          {days.map((day) => {
            const items = c.visible.filter((e) => !e.allDay && isSameDay(day, e.date))
            const split = items.filter((e) => e.lane !== undefined).length > 1
            return (
              <div
                key={day.getTime()}
                className={css.day}
                data-active={isSameDay(day, c.date)}
                data-weekend={isWeekend(day)}
              >
                {items.map((e) => card(e, split && e.lane !== undefined))}
                {isSameDay(day, today) && <i aria-hidden>✦</i>}
              </div>
            )
          })}
          {includesToday && (
            <div className={css.line}>
              <time>{clock(now)}</time>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
