import { useState } from 'react'
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { today, now, events, type CalendarId, type Sample } from '../../mocks/fixtures'

export const views = ['Ngày', 'Tuần', 'Tháng'] as const
type View = (typeof views)[number]
export function clock(minutes: number) {
  return [Math.floor(minutes / 60), minutes % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
export const timeLabel = (item: Sample) =>
  item.allDay ? 'Cả ngày' : clock(item.start) + ' – ' + clock(item.end)
export const weekday = (date: Date) => (date.getDay() ? 'Thứ ' + (date.getDay() + 1) : 'CN')
export const monthTitle = (day: Date) => format(day, "'Tháng' M, yyyy")
const monday = { weekStartsOn: 1 } as const
export function monthDays(date: Date) {
  return eachDayOfInterval({
    start: startOfWeek(startOfMonth(date), monday),
    end: endOfWeek(endOfMonth(date), monday),
  })
}
export function useCalendar() {
  const [date, setDate] = useState(today)
  const [view, setView] = useState<View>(() =>
    matchMedia('(max-width:719px)').matches ? 'Ngày' : 'Tuần',
  )
  const [hidden, setHidden] = useState<CalendarId[]>([])
  const visible = events.filter((item) => !hidden.includes(item.maNhom))
  const next = visible.find((item) => isSameDay(item.date, today) && item.start > now)
  const week = eachDayOfInterval({ start: startOfWeek(date, monday), end: endOfWeek(date, monday) })
  const period =
    view === 'Ngày'
      ? weekday(date) + ', ngày ' + format(date, 'dd/MM')
      : view === 'Tháng'
        ? 'Năm ' + date.getFullYear()
        : format(week[0], week[0].getMonth() === week[6].getMonth() ? 'd' : 'd/M') +
          ' – ' +
          format(week[6], "d 'tháng' M")
  function step(delta: number) {
    setDate(
      view === 'Tháng' ? addMonths(date, delta) : addDays(date, delta * (view === 'Tuần' ? 7 : 1)),
    )
  }
  function toggle(id: CalendarId) {
    setHidden((last) => (last.includes(id) ? last.filter((v) => v !== id) : [...last, id]))
  }
  return { date, setDate, view, setView, hidden, toggle, visible, next, week, period, step }
}
export type Calendar = ReturnType<typeof useCalendar>
