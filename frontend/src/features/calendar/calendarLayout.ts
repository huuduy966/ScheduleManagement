import { parseISO } from 'date-fns'
import type { EventDto } from '../../types/event'
import { dayKey, localParts, zone } from './calendarDates'
import { validateRequest } from '../events/eventMapper'

// Không ghi các mốc đã cắt để vẽ ngược vào DTO.
export function project(event: EventDto, timeZone = zone) {
  const { gioBatDau, gioKetThuc, ngayBatDau, ngayKetThuc } = event
  validateRequest({ tieuDe: event.tieuDe, gioBatDau, gioKetThuc, ngayBatDau, ngayKetThuc }, 'PUT')
  const first = gioBatDau ? localParts(new Date(gioBatDau), timeZone) : null
  const last = gioKetThuc ? localParts(new Date(gioKetThuc), timeZone) : null
  const from = first?.day ?? ngayBatDau!
  return {
    ...event,
    maNhom: event.maNhom ?? null,
    date: parseISO(from),
    from,
    to: last?.day ?? ngayKetThuc!,
    start: first?.minutes ?? 0,
    end: last?.minutes ?? 1440,
    allDay: !first,
  }
}
export type CalendarItem = ReturnType<typeof project>
export function onDay(item: CalendarItem, day: Date) {
  const key = dayKey(day)
  return item.from <= key && (item.to > key || (item.to === key && item.end > 0))
}
export type Segment = {
  event: CalendarItem
  day: string
  start: number
  end: number
  lane: number
  lanes: number
  cluster: number
}
export function layoutDay(events: CalendarItem[], date: Date) {
  const day = dayKey(date)
  const slices: Segment[] = events
    .filter((e) => !e.allDay && onDay(e, date))
    .map((event) => ({
      event,
      day,
      start: event.from < day ? 0 : event.start,
      end: event.to > day ? 1440 : event.end,
      lane: 0,
      lanes: 1,
      cluster: 0,
    }))
    .sort((a, b) => a.start - b.start || b.end - a.end || a.event.maSuKien - b.event.maSuKien)
  let ends: number[] = []
  let first = 0
  function finish(until: number) {
    for (let i = first; i < until; i++) slices[i].lanes = ends.length
  }
  slices.forEach((s, i) => {
    if (ends.every((end) => end <= s.start)) {
      finish(i)
      first = i
      ends = []
    }
    const free = ends.findIndex((end) => end <= s.start)
    s.lane = free < 0 ? ends.length : free
    s.cluster = first
    ends[s.lane] = s.end
  })
  finish(slices.length)
  return slices
}
