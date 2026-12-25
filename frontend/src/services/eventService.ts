import type {
  CreateEventRequest,
  UpdateEventRequest,
  EventDto,
  DateRange,
  ProblemDetails,
  ViewerRequest,
} from '../types/event'
import {
  ERROR_CODES,
  STATUS_DEFAULTS,
  buildUrl,
  resolveBaseUrl,
  type HttpClient,
  type HttpErrorStatus,
} from './http'

export type EventService = {
  list: (range: DateRange, maNhom?: number) => Promise<EventDto[]>
  get: (id: number) => Promise<EventDto>
  create: (data: CreateEventRequest) => Promise<EventDto>
  update: (id: number, data: UpdateEventRequest) => Promise<EventDto>
  remove: (id: number) => Promise<void>
}
export type EventApi = EventService & {
  setViewers: (id: number, data: ViewerRequest) => Promise<EventDto>
}

export function eventsUrl(range?: DateRange, id?: number, maNhom?: number) {
  const base = resolveBaseUrl()
  if (range) return buildUrl(base, '/events', { from: range.from, to: range.to, maNhom })
  return buildUrl(base, id === undefined ? '/events' : '/events/' + id)
}

export function problem(
  status: HttpErrorStatus,
  detail: string = STATUS_DEFAULTS[status][1],
  field?: string,
): ProblemDetails & { field?: string } {
  return { status, title: STATUS_DEFAULTS[status][1], maLoi: STATUS_DEFAULTS[status][0], detail, field }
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
  const known = ERROR_CODES[error.maLoi as keyof typeof ERROR_CODES]
  if (known) return known
  if (error.detail) return error.detail
  return STATUS_DEFAULTS[error.status as HttpErrorStatus]?.[1] ?? `Lỗi HTTP ${error.status}.`
}

export function createEventApi(http: HttpClient): EventApi {
  return {
    list: (range, maNhom) =>
      http.request<EventDto[]>('/events', {
        query: { from: range.from, to: range.to, maNhom },
      }),
    get: (id) => http.request<EventDto>(`/events/${id}`),
    create: (data) => http.request<EventDto>('/events', { method: 'POST', body: data }),
    update: (id, data) => http.request<EventDto>(`/events/${id}`, { method: 'PUT', body: data }),
    remove: (id) => http.request<void>(`/events/${id}`, { method: 'DELETE' }),
    setViewers: (id, data) =>
      http.request<EventDto>(`/events/${id}/viewers`, { method: 'PUT', body: data }),
  }
}
