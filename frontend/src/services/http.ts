import type { AuthResponse } from '../types/auth'
import type { ProblemDetails } from '../types/event'

export type QueryValue = string | number | boolean | null | undefined
export type HttpOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  query?: Record<string, QueryValue>
  body?: unknown
  auth?: boolean
  signal?: AbortSignal
}
export type SessionTokens = {
  accessToken: string
  refreshToken: string
  hetHanLuc: string
}
export type HttpClientConfig = {
  baseUrl?: string
  fetcher?: typeof fetch
  onSessionUpdate?: (session: AuthResponse) => void
  onExpired?: () => void
}

// Bảng mã lỗi chung UTL-06 (8 mã HTTP và các maLoi nghiệp vụ từ backend main).
export const ERROR_CODES = {
  DU_LIEU_KHONG_HOP_LE: 'Kiểm tra lại định dạng và các trường bắt buộc.',
  CHUA_XAC_THUC: 'Phiên đã hết hạn. Vui lòng đăng nhập lại.',
  KHONG_DU_QUYEN: 'Bạn không có quyền thực hiện thao tác này.',
  KHONG_PHAI_TRUONG_NHOM: 'Thao tác này chỉ dành cho trưởng nhóm.',
  KHONG_TIM_THAY: 'Không tìm thấy tài nguyên.',
  XUNG_DOT_DU_LIEU: 'Dữ liệu xung đột với trạng thái hiện tại.',
  EMAIL_DA_TON_TAI: 'Email này đã được đăng ký.',
  CHUA_LIEN_KET_GOOGLE: 'Tài khoản chưa liên kết với Google Calendar.',
  THANH_VIEN_DA_TON_TAI: 'Người dùng này đã là thành viên của nhóm.',
  KHONG_THE_XOA_TRUONG_NHOM: 'Không thể xóa trưởng nhóm khỏi nhóm.',
  VI_PHAM_NGHIEP_VU: 'Dữ liệu vi phạm quy tắc nghiệp vụ.',
  THU_TU_THOI_GIAN_KHONG_HOP_LE: 'Kiểm tra lại thời điểm kết thúc.',
  NGUOI_XEM_KHONG_THUOC_NHOM: 'Danh sách người xem chứa thành viên không thuộc nhóm.',
  KHONG_PHAI_SU_KIEN_NHOM: 'Chỉ sự kiện nhóm mới hỗ trợ phân quyền người xem.',
  LOI_HE_THONG: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.',
  LOI_GOOGLE: 'Không thể hoàn tất yêu cầu với Google. Lịch nội bộ vẫn được giữ nguyên.',
} as const

export const STATUS_DEFAULTS = {
  400: ['DU_LIEU_KHONG_HOP_LE', ERROR_CODES.DU_LIEU_KHONG_HOP_LE],
  401: ['CHUA_XAC_THUC', ERROR_CODES.CHUA_XAC_THUC],
  403: ['KHONG_DU_QUYEN', ERROR_CODES.KHONG_DU_QUYEN],
  404: ['KHONG_TIM_THAY', ERROR_CODES.KHONG_TIM_THAY],
  409: ['XUNG_DOT_DU_LIEU', ERROR_CODES.XUNG_DOT_DU_LIEU],
  422: ['THU_TU_THOI_GIAN_KHONG_HOP_LE', ERROR_CODES.THU_TU_THOI_GIAN_KHONG_HOP_LE],
  500: ['LOI_HE_THONG', ERROR_CODES.LOI_HE_THONG],
  502: ['LOI_GOOGLE', ERROR_CODES.LOI_GOOGLE],
} as const

export type HttpErrorStatus = keyof typeof STATUS_DEFAULTS

export function resolveBaseUrl(raw?: string) {
  const value = (raw ?? import.meta.env.VITE_API_BASE_URL ?? '/api').trim()
  return (value || '/api').replace(/\/+$/, '')
}

export function buildUrl(base: string, path: string, query?: Record<string, QueryValue>) {
  const cleanPath = path.startsWith('/') ? path : '/' + path
  const normalized =
    base.endsWith('/api') && cleanPath.startsWith('/api/') ? cleanPath.slice(4) : cleanPath
  const params = new URLSearchParams()
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) params.set(key, String(value))
    }
  }
  const qs = params.toString()
  return base + normalized + (qs ? '?' + qs : '')
}

export function fallbackProblem(status: number, detail?: string): ProblemDetails {
  const known = STATUS_DEFAULTS[status as HttpErrorStatus]
  const code = known?.[0] ?? 'LOI_HTTP'
  const text = detail || known?.[1] || `Không thể hoàn tất yêu cầu (HTTP ${status}).`
  return { status, title: text, maLoi: code, detail: text }
}

export async function parseProblem(response: Response): Promise<ProblemDetails> {
  const raw = await response.text().catch(() => '')
  if (raw) {
    try {
      const data = JSON.parse(raw) as Partial<ProblemDetails>
      if (data && typeof data === 'object' && typeof data.maLoi === 'string') {
        const fallback = fallbackProblem(response.status)
        return {
          type: typeof data.type === 'string' ? data.type : undefined,
          title: typeof data.title === 'string' ? data.title : fallback.title,
          status: typeof data.status === 'number' ? data.status : response.status,
          detail: typeof data.detail === 'string' && data.detail ? data.detail : fallback.detail,
          maLoi: data.maLoi,
        }
      }
    } catch {
      // Body không phải JSON (HTML/plain text) -> dùng thông điệp mặc định theo HTTP status.
    }
  }
  return fallbackProblem(response.status)
}

export function createHttpClient(config: HttpClientConfig = {}) {
  const baseUrl = resolveBaseUrl(config.baseUrl)
  const fetcher =
    config.fetcher ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init))
  let tokens: SessionTokens | null = null
  let refreshing: Promise<AuthResponse> | null = null
  let restored: { session: number; refreshToken: string; promise: Promise<AuthResponse> } | null =
    null
  // Chỉ đổi phiên khi đăng nhập hoặc đăng xuất. Refresh chỉ xoay cặp token.
  let session = 0

  function setTokens(next: SessionTokens | null) {
    session++
    refreshing = null
    restored = null
    tokens = next ? { ...next } : null
  }
  function assertCurrent(start: number) {
    if (start !== session) throw new DOMException('Phiên đã thay đổi.', 'AbortError')
  }
  function getTokens() {
    return tokens ? { ...tokens } : null
  }

  function exchangeRefresh(currentRefresh: string, notifyExpired: boolean): Promise<AuthResponse> {
    if (!refreshing) {
      const start = session
      refreshing = (async () => {
        const response = await fetcher(buildUrl(baseUrl, '/auth/refresh'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: currentRefresh }),
        })
        if (!response.ok) throw await parseProblem(response)
        const data = (await response.json()) as AuthResponse
        assertCurrent(start)
        tokens = {
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          hetHanLuc: data.hetHanLuc,
        }
        if (notifyExpired) restored = null
        config.onSessionUpdate?.(data)
        return data
      })()
        .catch((error) => {
          assertCurrent(start)
          if (notifyExpired) {
            setTokens(null)
            config.onExpired?.()
          } else {
            tokens = null
          }
          throw error
        })
        .finally(() => {
          if (start === session) refreshing = null
        })
    }
    return refreshing
  }

  async function doRefresh(): Promise<AuthResponse> {
    if (!tokens?.refreshToken) throw fallbackProblem(401)
    return exchangeRefresh(tokens.refreshToken, true)
  }

  function restoreSession(refreshToken: string): Promise<AuthResponse> {
    if (!refreshToken) return Promise.reject(fallbackProblem(401))
    if (restored && restored.session === session && restored.refreshToken === refreshToken) {
      return restored.promise
    }
    const start = session
    const promise = exchangeRefresh(refreshToken, false)
    restored = { session: start, refreshToken, promise }
    promise.catch(() => {
      if (restored?.promise === promise) restored = null
    })
    return promise
  }

  async function request<T>(path: string, options: HttpOptions = {}, retried = false): Promise<T> {
    const method = options.method ?? 'GET'
    const start = session
    const sent = tokens
    const auth = options.auth !== false
    const headers: Record<string, string> = {}
    if (options.body !== undefined) headers['Content-Type'] = 'application/json'
    if (auth && tokens?.accessToken) headers.Authorization = `Bearer ${tokens.accessToken}`

    let response: Response
    try {
      response = await fetcher(buildUrl(baseUrl, path, options.query), {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: options.signal,
      })
    } catch (error) {
      assertCurrent(start)
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      throw new Error('Mất kết nối tới máy chủ.')
    }

    assertCurrent(start)
    const canRefresh =
      response.status === 401 &&
      auth &&
      !retried &&
      path !== '/auth/login' &&
      path !== '/auth/refresh' &&
      Boolean(tokens?.refreshToken)

    if (canRefresh) {
      // 401 đến muộn có thể thuộc về token đã được thay thế.
      if (sent === tokens) await doRefresh()
      assertCurrent(start)
      return request<T>(path, options, true)
    }

    if (!response.ok) {
      const problem = await parseProblem(response)
      assertCurrent(start)
      throw problem
    }
    if (response.status === 204) return undefined as T
    const result = await response.json()
    assertCurrent(start)
    return result as T
  }

  return { baseUrl, getTokens, setTokens, restoreSession, request }
}

export type HttpClient = ReturnType<typeof createHttpClient>
