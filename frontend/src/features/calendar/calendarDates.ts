import {
  addDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import type { DateRange, EventFields } from '../../types/event'
export const zone = 'Asia/Ho_Chi_Minh'
export const views = ['Ngày', 'Tuần', 'Tháng'] as const
export type View = (typeof views)[number]
export const dayKey = (date: Date) => format(date, 'yyyy-MM-dd')
export function clock(minutes: number) {
  return [Math.floor(minutes / 60), minutes % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
export const timeLabel = (item: { allDay: boolean; start: number; end: number }) =>
  item.allDay ? 'Cả ngày' : clock(item.start) + ' – ' + clock(item.end)
const monday = { weekStartsOn: 1 } as const
export function monthDays(date: Date) {
  return eachDayOfInterval({
    start: startOfWeek(startOfMonth(date), monday),
    end: endOfWeek(endOfMonth(date), monday),
  })
}

// Date trên lưới là ngày lịch. Chỉ đổi sang thời điểm tuyệt đối ở biên dịch vụ.
const formats = new Map<string, Intl.DateTimeFormat>()
export function localParts(instant: Date, timeZone = zone) {
  let formatter = formats.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('sv-SE', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
    formats.set(timeZone, formatter)
  }
  const parts = Object.fromEntries(formatter.formatToParts(instant).map((p) => [p.type, p.value]))
  return {
    day: [parts.year, parts.month, parts.day].join('-'),
    time: [parts.hour, parts.minute, parts.second].join(':'),
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  }
}
export function midnight(day: string, timeZone = zone) {
  const target = Date.parse(day + 'T00:00:00Z')
  let value = target
  // Tính offset tại chính mốc cần lấy vì hai đầu kỳ có thể khác offset.
  for (let i = 0; i < 3; i++) {
    const p = localParts(new Date(value), timeZone)
    const delta = target - Date.parse(p.day + 'T' + p.time + 'Z')
    if (!delta) break
    value += delta
  }
  return value
}
export function nextDay(day: string) {
  const d = new Date(day + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}
export function visibleRange(view: View, date: Date, timeZone = zone): DateRange {
  const days =
    view === 'Tháng'
      ? monthDays(date)
      : view === 'Tuần'
        ? eachDayOfInterval({ start: startOfWeek(date, monday), end: endOfWeek(date, monday) })
        : [date]
  const iso = (day: Date) => new Date(midnight(dayKey(day), timeZone)).toISOString()
  return { from: iso(days[0]), to: iso(addDays(days.at(-1)!, 1)) }
}
type Times = Pick<EventFields, 'gioBatDau' | 'gioKetThuc' | 'ngayBatDau' | 'ngayKetThuc' | 'muiGio'>
export function inRange(event: Times, range: DateRange) {
  const tz = event.muiGio || zone
  const start = event.ngayBatDau ? midnight(event.ngayBatDau, tz) : Date.parse(event.gioBatDau!)
  const end = event.ngayKetThuc
    ? midnight(nextDay(event.ngayKetThuc), tz)
    : Date.parse(event.gioKetThuc!)
  return start < Date.parse(range.to) && end > Date.parse(range.from)
}
