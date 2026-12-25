import { problem } from '../../services/eventService'
import type { CreateEventRequest, UpdateEventRequest, ViewerRequest } from '../../types/event'
export type EventDraft = CreateEventRequest
const allowed = [
  'tieuDe',
  'moTa',
  'muiGio',
  'gioBatDau',
  'gioKetThuc',
  'ngayBatDau',
  'ngayKetThuc',
  'cheDoXem',
  'danhSachNguoiXem',
]
function validDate(value: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(value) &&
    !isNaN(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value) &&
    !value.startsWith('0000')
  )
}
export function validTime(value: string) {
  return (
    /^\d{4}-\d\d-\d\d[Tt]([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?([Zz]|[+-]\d\d:\d\d)$/.test(
      value,
    ) &&
    validDate(value.slice(0, 10)) &&
    Number.isFinite(Date.parse(value))
  )
}
export function validateRequest(data: CreateEventRequest, method: 'POST' | 'PUT') {
  const { tieuDe, gioBatDau: a, gioKetThuc: b, ngayBatDau: c, ngayKetThuc: d, muiGio: tz } = data
  if (Object.keys(data).some((k) => !allowed.includes(k) && !(method === 'POST' && k === 'maNhom')))
    throw problem(400)
  if (!tieuDe?.trim() || Array.from(tieuDe.trim()).length > 255)
    throw problem(400, 'Nhập tiêu đề từ 1 đến 255 ký tự.', 'tieuDe')
  if (tz) {
    try {
      if (tz.length > 100 || /^[+-]/.test(tz)) throw Error()
      new Intl.DateTimeFormat('vi', { timeZone: tz })
    } catch {
      throw problem(400, 'Dùng tên múi giờ IANA, ví dụ Asia/Ho_Chi_Minh.', 'muiGio')
    }
  }
  if (a && b && c == null && d == null) {
    if (!validTime(a) || !validTime(b))
      throw problem(400, 'Cần đủ ngày, giờ và múi giờ.', 'gioBatDau')
    if (Date.parse(a) >= Date.parse(b))
      throw problem(422, 'Giờ kết thúc phải sau giờ bắt đầu.', 'gioKetThuc')
  } else if (c && d && a == null && b == null) {
    if (!validDate(c) || !validDate(d)) throw problem(400, 'Ngày không hợp lệ.', 'ngayBatDau')
    if (c > d) throw problem(422, 'Ngày cuối phải từ ngày bắt đầu trở đi.', 'ngayKetThuc')
  } else throw problem(400, 'Điền đủ một cặp ngày hoặc một cặp giờ.', 'ngayBatDau')
  if (data.maNhom != null && data.cheDoXem === 'RiengTu') throw problem(400)
  if (data.cheDoXem === 'GioiHan') toViewerRequest(data)
}
export function toViewerRequest(draft: EventDraft): ViewerRequest {
  const ids = draft.danhSachNguoiXem ?? []
  if (draft.cheDoXem === 'CongKhai') return { cheDoXem: 'CongKhai', danhSachMaND: [] }
  if (
    draft.cheDoXem !== 'GioiHan' ||
    !ids.length ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !Number.isInteger(id) || id <= 0)
  )
    throw problem(400, 'Chọn ít nhất một người xem, không trùng nhau.', 'viewers')
  return { cheDoXem: 'GioiHan', danhSachMaND: [...ids] }
}
function fields(draft: EventDraft): UpdateEventRequest {
  const data: UpdateEventRequest = { tieuDe: draft.tieuDe.trim() }
  for (const key of ['gioBatDau', 'gioKetThuc', 'ngayBatDau', 'ngayKetThuc'] as const) {
    if (draft[key] != null) data[key] = draft[key]
  }
  if (draft.moTa !== undefined) data.moTa = draft.moTa
  if (draft.muiGio) data.muiGio = draft.muiGio.trim()
  return data
}
export function toCreateRequest<T extends EventDraft>(draft: T): CreateEventRequest {
  const data: CreateEventRequest = fields(draft)
  if (draft.maNhom != null) {
    const viewers = toViewerRequest(draft)
    data.maNhom = draft.maNhom
    data.cheDoXem = viewers.cheDoXem
    if (data.cheDoXem === 'GioiHan') data.danhSachNguoiXem = viewers.danhSachMaND
  }
  validateRequest(data, 'POST')
  return data
}
export function toUpdateRequest<T extends EventDraft>(draft: T) {
  const data = fields(draft)
  validateRequest(data, 'PUT')
  return data
}
