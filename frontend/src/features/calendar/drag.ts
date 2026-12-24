import type { EventService } from '../../services/eventService'
import { toUpdateRequest } from '../events/eventMapper'
import { project, type CalendarItem, type Segment } from './calendarLayout'
import { nextDay } from './calendarDates'

export const holdMs = 350
export function gesture(dx: number, dy: number, touch: boolean) {
  if (Math.hypot(dx, dy) < 6) return 'wait'
  return touch ? 'swipe' : 'drag'
}

export function edge(y: number, height: number, touch: boolean) {
  const band = Math.max(4, Math.min(height * 0.19, touch ? 11 : 6))
  if (y < band) return 'start'
  if (height - y <= band) return 'end'
  return 'move'
}

export function scrollSpeed(distance: number, margin = 43) {
  return Math.min(13, Math.max(0, margin - distance) * 0.26)
}

const snap = (value: number) => 15 * Math.round(value / 15)
export function selection(anchor: number, minute: number) {
  const a = snap(anchor),
    b = snap(minute)
  const start = Math.max(0, Math.min(a, b, 1425))
  return { start, end: Math.min(1440, Math.max(a, b, start + 15)) }
}

// Lưới GMT+7. Khi dời thẻ, dịch cả hai mốc gốc cùng một lượng,
// kể cả khi chỉ nắm đoạn sau nửa đêm hoặc thẻ có số giây lẻ.
const origin = (day: string) => Date.parse(day + 'T00:00:00+07:00')
export type EditMode = ReturnType<typeof edge>
// Chỉ cho kéo mép thật, bỏ qua đường cắt để vẽ thẻ qua đêm.
export function editMode(s: Segment, y: number, height: number, touch: boolean): EditMode {
  const mode = edge(y, height, touch)
  if (mode === 'start' && s.day !== s.event.from) return 'move'
  const endsAtMidnight = s.event.end === 0 && nextDay(s.day) === s.event.to
  if (mode === 'end' && s.day !== s.event.to && !endsAtMidnight) return 'move'
  return mode
}
export function changeTime(
  item: CalendarItem,
  mode: EditMode,
  day: string,
  anchor: number,
  target: string,
  minute: number,
) {
  const start = Date.parse(item.gioBatDau!)
  const end = Date.parse(item.gioKetThuc!)
  const delta = origin(target) - origin(day) + snap(minute - anchor) * 60000
  const point = origin(day) + snap(minute) * 60000
  let a = start,
    b = end
  if (mode === 'move') {
    a += delta
    b += delta
  } else if (mode === 'start') a = point
  else b = point
  if (a >= b) return null
  if (a === start && b === end) return item
  return project({
    ...item,
    gioBatDau: new Date(a).toISOString(),
    gioKetThuc: new Date(b).toISOString(),
  })
}

export function saveChange(service: EventService, item: CalendarItem) {
  const { maSuKien, tieuDe, gioBatDau, gioKetThuc } = item
  return service.update(maSuKien, toUpdateRequest({ tieuDe, gioBatDau, gioKetThuc }))
}
