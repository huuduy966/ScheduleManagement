import { composing } from './useCalendarShortcuts'
import { format, isSameDay, isSameMonth, isWeekend } from 'date-fns'
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { palette } from '../../mocks/fixtures'
import { Button } from '../../components/ui/Controls'
import { Dialog } from '../../components/ui/Feedback'
import { layoutDay, onDay, type CalendarItem, type Segment } from './calendarLayout'
import { clock, monthDays, timeLabel, weekday, type Calendar } from './useCalendar'
import { dayKey } from './calendarDates'
import type { Slot } from '../events/draft'
import { useEventDrag } from './useEventDrag'
import { editMode } from './drag'
import { createPortal } from 'react-dom'
import { OrbitLine, TimeComet, UpcomingArc } from '../../components/astral/CalendarSky'
import css from './grid.module.css'
type Props = {
  calendar: Calendar
  show: (event: CalendarItem) => void
  create: (slot: Slot) => void
}
type More = (items: CalendarItem[], date: Date) => void
const hours = Array.from({ length: 24 }, (_, i) => i)
function DayHeading({ day, selected }: { day: Date; selected: boolean }) {
  return (
    <div className={css.label} data-active={selected}>
      {weekday(day)} <strong data-heading={dayKey(day)}>{day.getDate()}</strong>
    </div>
  )
}

function describe(e: CalendarItem, c: Calendar) {
  return [e.tieuDe, c.calendarName(e.maNhom), timeLabel(e)].join(', ')
}
function MonthView({ calendar: c, show, more }: Props & { more: More }) {
  const panel = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const root = panel.current!
    const cell = root.querySelector<HTMLElement>('[data-active="true"]')
    if (!cell) return
    const bounds = root.getBoundingClientRect(),
      rect = cell.getBoundingClientRect()
    if (rect.top < bounds.top || rect.bottom > bounds.bottom)
      root.scrollTop += rect.top - bounds.top - (bounds.height - rect.height) / 2
  }, [c.date])
  return (
    <section aria-label="Lưới lịch" className={css.month} ref={panel}>
      {monthDays(c.date).map((day) => {
        const items = c.visible.filter((e) => onDay(e, day))
        return (
          <div
            key={dayKey(day)}
            data-active={isSameDay(day, c.date)}
            data-outside={!isSameMonth(day, c.date)}
            data-column=""
            data-date={dayKey(day)}
          >
            <button
              aria-label={'Mở ngày ' + format(day, 'dd/MM/yyyy')}
              onClick={() => {
                c.setDate(day)
                c.setView('Ngày')
              }}
            >
              <span>{weekday(day)}</span>{' '}
              <strong data-heading={dayKey(day)}>{day.getDate()}</strong>
            </button>
            {items.slice(0, 2).map((e) => (
              <button
                key={e.maSuKien}
                data-id={e.maSuKien}
                data-color={palette(e.maNhom)}
                aria-label={describe(e, c)}
                title={describe(e, c)}
                onClick={() => show(e)}
              >
                {e.tieuDe}
              </button>
            ))}
            {items.length > 2 && (
              <button
                aria-label={
                  'Xem thêm ' + (items.length - 2) + ' sự kiện ngày ' + format(day, 'dd/MM')
                }
                onClick={() => more(items, day)}
              >
                +{items.length - 2}
              </button>
            )}
          </div>
        )
      })}
    </section>
  )
}

// Mở rộng đều hai phía cho thẻ dưới 26 phút, không sửa thời gian gốc.
function visualStart(start: number, end: number) {
  return Math.max(0, Math.min(start - Math.max(0, 26 - (end - start)) / 2, 1440 - 26))
}
// Gom cụm quá chật thành một nút. Các thẻ ngắn sát nhau cũng cần đủ chỗ bấm.
function blocks(slices: Segment[]) {
  const groups: Segment[][] = []
  for (const slice of slices) {
    const last = groups.at(-1)
    if (
      last &&
      last.some(
        (s) =>
          s.cluster === slice.cluster ||
          (s.end <= slice.start &&
            Math.max(s.end, visualStart(s.start, s.end) + 26) >
              visualStart(slice.start, slice.end)),
      )
    )
      last.push(slice)
    else groups.push([slice])
  }
  return groups.flatMap((group) =>
    group.some((s) => s.lanes > 2 || s.cluster !== group[0].cluster)
      ? [group]
      : group.map((s) => [s]),
  )
}
function position(start: number, end: number, lane = 0, lanes = 1): CSSProperties {
  // Căn giữa thẻ ngắn trong vùng đã mở rộng, kể cả ở hai đầu ngày.
  const slot = `var(--hour-height) * ${Math.max(26, end - start) / 60}`
  const gap = `clamp(0px, (${slot} - 24px) / 2, 3px)`
  return {
    top: `calc(var(--hour-height) * ${visualStart(start, end) / 60} + ${gap})`,
    height: `max(24px, calc(${slot} - 2 * ${gap}))`,
    left: lane === 1 ? 'calc(50% + 2px)' : undefined,
    right: lane === 0 && lanes === 2 ? 'calc(50% + 2px)' : undefined,
  }
}
function TimeGrid({ calendar: c, show, more, create }: Props & { more: More }) {
  const { today, now } = c
  const days = c.view === 'Ngày' ? [c.date] : c.week
  const panel = useRef<HTMLElement>(null)
  const { begin, preview, handlers, floating } = useEventDrag(panel, c, create)
  const { slot, item, ghost } = preview ?? {}
  function marker(day: Date) {
    const range = item
      ? layoutDay([item], day)[0]
      : slot && !slot.lastDay && isSameDay(day, slot.date)
        ? slot
        : null
    if (!range || !range.end) return null
    return (
      <div
        className={css.marker}
        data-preview={ghost ? 'move' : 'select'}
        data-color={palette(item?.maNhom ?? null)}
        style={position(range.start, range.end)}
        aria-hidden
      >
        <time>
          {clock(range.start)} – {clock(range.end)}
        </time>
        {range.end - range.start >= 50 && <strong>{item?.tieuDe ?? 'Sự kiện mới'}</strong>}
      </div>
    )
  }
  useLayoutEffect(() => {
    const el = panel.current!
    el.scrollTop = 7 * parseFloat(getComputedStyle(el).getPropertyValue('--hour-height'))
  }, [])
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

  const hasAllDay = days.some((d) => c.visible.some((e) => e.allDay && onDay(e, d)))
  const style = {
    '--days': days.length,
    '--rows': hours.length,
    '--all-height': hasAllDay ? '51px' : '39px',
    '--now': now / 60,
  } as CSSProperties
  function card(event: CalendarItem, s?: Segment) {
    return (
      <button
        key={event.maSuKien}
        data-id={event.maSuKien}
        disabled={c.change.pending === event.maSuKien}
        aria-busy={c.change.pending === event.maSuKien}
        data-editable={!!s && c.canEdit(event)}
        data-lifted={event.maSuKien === item?.maSuKien}
        onPointerDown={s ? (e) => begin(e, s) : undefined}
        onPointerMove={
          s && c.canEdit(event)
            ? (e) => {
                if (e.buttons || e.pointerType === 'touch') return
                const rect = e.currentTarget.getBoundingClientRect()
                e.currentTarget.dataset.edge = editMode(s, e.clientY - rect.top, rect.height, false)
              }
            : undefined
        }
        className={css.event}
        style={s ? position(s.start, s.end, s.lane, s.lanes) : undefined}
        aria-label={describe(event, c)}
        title={describe(event, c)}
        data-next={event === c.next}
        data-color={palette(event.maNhom)}
        data-split={s?.lanes === 2}
        data-compact={!!s && s.end - s.start < 65}
        data-short={!!s && s.end - s.start < 44}
        onClick={() => show(event)}
      >
        <strong>{event.tieuDe}</strong>
        {!event.allDay && <span>{timeLabel(event)}</span>}
        {event === c.next && <UpcomingArc />}
      </button>
    )
  }
  return (
    <section className={css.panel} ref={panel} aria-label="Lưới lịch" {...handlers}>
      {ghost &&
        item &&
        createPortal(
          <div
            ref={floating}
            className={css.ghost}
            data-color={palette(item.maNhom)}
            style={ghost}
            aria-hidden
          >
            <time>{timeLabel(item)}</time>
            <strong>{item.tieuDe}</strong>
          </div>,
          document.body,
        )}
      <div className={css.grid} style={style} data-week={c.view === 'Tuần'}>
        <div className={css.head}>
          <small>GMT+7</small>
          {days.map((d) => (
            <DayHeading key={d.getTime()} day={d} selected={isSameDay(d, c.date)} />
          ))}
          <OrbitLine
            key={dayKey(days[0])}
            index={days.findIndex((day) => isSameDay(day, c.date))}
            days={days.length}
          />
        </div>
        <div className={css.all} data-all-day="">
          <div>Cả ngày</div>
          {days.map((day) => {
            const items = c.visible.filter((e) => e.allDay && onDay(e, day))
            return (
              <div
                key={dayKey(day)}
                data-date={dayKey(day)}
                onPointerDown={(e) => begin(e, 'all')}
                data-active={isSameDay(day, c.date)}
                data-weekend={isWeekend(day)}
              >
                {slot?.lastDay &&
                  dayKey(day) >= dayKey(slot.date) &&
                  dayKey(day) <= slot.lastDay && (
                    <div className={css.marker} data-preview="" data-color="personal" aria-hidden>
                      Sự kiện mới
                    </div>
                  )}
                {items.length > 1 ? (
                  <button className={css.more} onClick={() => more(items, day)}>
                    {items.length} sự kiện
                  </button>
                ) : (
                  items.map((e) => card(e))
                )}
              </div>
            )
          })}
        </div>
        <div className={css.body}>
          <div className={css.axis}>
            {hours.map((hour) => (
              <div key={hour}>
                {includesToday && hour === Math.floor(now / 60) ? null : clock(hour * 60)}
              </div>
            ))}
          </div>
          {days.map((day) => (
            <div
              key={dayKey(day)}
              className={css.day}
              data-column=""
              data-date={dayKey(day)}
              data-active={isSameDay(day, c.date)}
              data-weekend={isWeekend(day)}
            >
              {hours.map((h) => (
                <button
                  key={'slot' + h}
                  className={css.slot}
                  tabIndex={h === 9 ? 0 : -1}
                  aria-label={'Tạo lúc ' + clock(h * 60) + ' ngày ' + format(day, 'dd/MM')}
                  onPointerDown={(e) => begin(e, 'slot')}
                  onClick={() => create({ date: day, start: h * 60 })}
                  onKeyDown={(e) => {
                    if (
                      composing(e.nativeEvent) ||
                      e.altKey ||
                      e.metaKey ||
                      e.ctrlKey ||
                      e.shiftKey
                    )
                      return
                    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
                    if (step) {
                      e.preventDefault()
                      e.currentTarget.parentElement?.querySelectorAll('button')[h + step]?.focus()
                    }
                  }}
                />
              ))}
              {blocks(layoutDay(c.visible, day)).map((group) => {
                const s = group[0]
                if (group.length === 1) return card(s.event, s)
                const last = Math.max(...group.map((g) => g.end))
                return (
                  <button
                    key={s.event.maSuKien}
                    className={css.more}
                    style={position(s.start, last)}
                    onClick={() =>
                      more(
                        group.map((g) => g.event),
                        day,
                      )
                    }
                  >
                    {group.length} sự kiện{' '}
                    <span>
                      {clock(s.start)} – {clock(last)}
                    </span>
                  </button>
                )
              })}
              {marker(day)}
              {isSameDay(day, today) && <TimeComet tail={!isSameDay(day, days[0])} />}
            </div>
          ))}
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
export function CalendarGrid(props: Props) {
  const [list, setList] = useState<{ ids: number[]; date: Date }>()
  const more: More = (items, date) => setList({ ids: items.map((item) => item.maSuKien), date })
  const entries = list
    ? props.calendar.visible.filter(
        (item) => list.ids.includes(item.maSuKien) && onDay(item, list.date),
      )
    : []
  const View = props.calendar.view === 'Tháng' ? MonthView : TimeGrid
  return (
    <>
      <div ref={props.calendar.stage} className={css.stage} data-grid-stage="">
        <View {...props} more={more} />
      </div>
      {list && entries.length > 0 && (
        <Dialog
          label={'Lịch ngày ' + format(list.date, 'dd/MM/yyyy')}
          onClose={() => setList(undefined)}
        >
          <div className={css.list}>
            {entries.map((e) => (
              <Button
                key={e.maSuKien}
                data-id={e.maSuKien}
                onClick={() => {
                  setList(undefined)
                  props.show(e)
                }}
              >
                {timeLabel(e)} · {e.tieuDe}
              </Button>
            ))}
          </div>
        </Dialog>
      )}
    </>
  )
}
