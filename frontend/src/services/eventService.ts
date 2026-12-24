import type {
  CreateEventRequest,
  UpdateEventRequest,
  EventDto,
  DateRange,
  ProblemDetails,
} from '../types/event'
export type EventService = {
  list: (range: DateRange) => Promise<EventDto[]>
  get: (id: number) => Promise<EventDto>
  create: (data: CreateEventRequest) => Promise<EventDto>
  update: (id: number, data: UpdateEventRequest) => Promise<EventDto>
  remove: (id: number) => Promise<void>
}
export function eventsUrl(range?: DateRange, id?: number) {
  const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')
  const path = base + '/events'
  if (range) return path + '?' + new URLSearchParams({ from: range.from, to: range.to })
  return id === undefined ? path : path + '/' + id
}
const errors = {
  400: ['DU_LIEU_KHONG_HOP_LE', 'Kiểm tra lại định dạng và các trường bắt buộc.'],
  401: ['CHUA_XAC_THUC', 'Phiên đã hết hạn. Vui lòng đăng nhập lại.'],
  403: ['KHONG_DU_QUYEN', 'Bạn không có quyền truy cập sự kiện này.'],
  404: ['KHONG_TIM_THAY', 'Sự kiện không còn tồn tại.'],
  422: ['THU_TU_THOI_GIAN_KHONG_HOP_LE', 'Kiểm tra lại thời điểm kết thúc.'],
} as const
export function problem(
  status: keyof typeof errors,
  detail: string = errors[status][1],
  field?: string,
): ProblemDetails & { field?: string } {
  return { status, title: errors[status][1], maLoi: errors[status][0], detail, field }
}
export function isProblem(error: unknown): error is ProblemDetails & { field?: string } {
  return (
    !!error &&
    typeof error === 'object' &&
    'status' in error &&
    'maLoi' in error &&
    'detail' in error
  )
}
export function message(error: ProblemDetails) {
  return Object.values(errors).find(([code]) => code === error.maLoi)?.[1] ?? error.detail
}
