import { dayKey, nextDay, zone, midnight } from '../calendar/calendarDates'
import { clock } from '../calendar/useCalendar'
import type { CalendarItem } from '../calendar/calendarLayout'
import type { EventDto } from '../../types/event'
import type { EventDraft } from './eventMapper'
import { problem } from '../../services/eventService'
// Phút tính từ 00:00. Hàng cả ngày dùng ngày cuối (tính cả ngày đó).
export type Slot = { date: Date; start: number; end?: number; lastDay?: string }
export function initialDraft(slot: Slot, item?: CalendarItem) {
  const start = dayKey(slot.date)
  const end = slot.end ?? slot.start + 60
  return {
    tieuDe: item?.tieuDe ?? '',
    moTa: item?.moTa ?? '',
    muiGio: item?.muiGio ?? zone,
    allDay: item?.allDay ?? !!slot.lastDay,
    ngayBatDau: item?.from ?? start,
    ngayKetThuc: item?.to ?? slot.lastDay ?? (end >= 1440 ? nextDay(start) : start),
    gioBatDau: clock(item && !item.allDay ? item.start : slot.start),
    gioKetThuc: clock(item && !item.allDay ? item.end : end % 1440),
    maNhom: item?.maNhom ?? (null as number | null),
    cheDoXem: item?.cheDoXem ?? ('CongKhai' as EventDto['cheDoXem']),
    danhSachNguoiXem: item?.danhSachNguoiXem ?? ([] as number[]),
  }
}
export type FormState = ReturnType<typeof initialDraft>
export function toDraft(f: FormState, old?: CalendarItem) {
  const body: EventDraft = {
    tieuDe: f.tieuDe,
    maNhom: f.maNhom,
    cheDoXem: f.cheDoXem,
    danhSachNguoiXem: f.danhSachNguoiXem,
  }
  if (f.moTa !== (old?.moTa ?? '')) body.moTa = f.moTa || null
  if (f.muiGio.trim() !== (old?.muiGio ?? zone)) body.muiGio = f.muiGio.trim() || zone
  for (const k of ['ngayBatDau', 'ngayKetThuc'] as const)
    if (!f[k]) throw problem(400, 'Chọn ngày cho sự kiện.', k)
  if (f.allDay) {
    body.ngayBatDau = f.ngayBatDau
    body.ngayKetThuc = f.ngayKetThuc
  } else {
    for (const k of ['gioBatDau', 'gioKetThuc'] as const)
      if (!f[k]) throw problem(400, 'Nhập giờ cho sự kiện.', k)
    // Người dùng nhập giờ theo lưới GMT+7. Giữ cả giây gốc khi chỉ sửa nội dung.
    body.gioBatDau =
      old?.gioBatDau && old.from === f.ngayBatDau && clock(old.start) === f.gioBatDau
        ? old.gioBatDau
        : f.ngayBatDau + 'T' + f.gioBatDau + ':00+07:00'
    body.gioKetThuc =
      old?.gioKetThuc && old.to === f.ngayKetThuc && clock(old.end) === f.gioKetThuc
        ? old.gioKetThuc
        : f.ngayKetThuc + 'T' + f.gioKetThuc + ':00+07:00'
  }
  return body
}
export function requestRange(body: EventDraft) {
  const tz = body.muiGio || zone
  return {
    from: body.gioBatDau ?? new Date(midnight(body.ngayBatDau!, tz)).toISOString(),
    to: body.gioKetThuc ?? new Date(midnight(nextDay(body.ngayKetThuc!), tz)).toISOString(),
  }
}
