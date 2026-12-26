import { describe, expect, test, vi } from 'vitest'
import { buildUrl, createHttpClient, resolveBaseUrl } from '../src/services/http'
import { isProblem, message } from '../src/services/eventService'

function jsonResponse(body: unknown, status = 200, contentType = 'application/json') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': contentType },
  })
}

const sampleAuth = (access: string, refresh: string) => ({
  accessToken: access,
  refreshToken: refresh,
  tokenType: 'bearer',
  hetHanLuc: '2026-12-26T00:00:00Z',
  nguoiDung: {
    maND: 1,
    hoTen: 'Minh Khánh',
    email: 'khanh@example.test',
    daLienKetGoogle: false,
    emailGoogle: null,
  },
})

describe('http client (FE-7.0)', () => {
  for (const status of [200, 401])
    test('Bỏ phản hồi refresh ' + status + ' sau khi đổi phiên', async () => {
      const onSessionUpdate = vi.fn(),
        onExpired = vi.fn()
      let finish!: (r: Response) => void
      const waiting = new Promise<Response>((resolve) => {
        finish = resolve
      })
      const fetcher = vi.fn<typeof fetch>(async (input) =>
        String(input).endsWith('/refresh') ? waiting : jsonResponse({}, 401),
      )
      const http = createHttpClient({ fetcher, onSessionUpdate, onExpired })
      http.setTokens(sampleAuth('a', 'r'))
      const old = http.request('/users/me')
      await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
      http.setTokens(null)
      if (status === 401) http.setTokens(sampleAuth('new', 'new-r'))
      finish(jsonResponse(sampleAuth('late', 'late-r'), status))
      await expect(old).rejects.toMatchObject({ name: 'AbortError' })
      expect(http.getTokens()?.accessToken).toBe(status === 401 ? 'new' : undefined)
      expect(onExpired).not.toHaveBeenCalled()
      expect(onSessionUpdate).not.toHaveBeenCalled()
      expect(fetcher).toHaveBeenCalledTimes(2)
    })
  test('401 về sau khi đã xoay token không tạo lần refresh thứ hai', async () => {
    let finish!: (r: Response) => void
    const waiting = new Promise<Response>((resolve) => {
      finish = resolve
    })
    let count = 0
    const http = createHttpClient({
      fetcher: async (input, init) => {
        if (String(input).endsWith('/refresh')) {
          count++
          return jsonResponse(sampleAuth('b', 'r2'))
        }
        if (new Headers(init?.headers).get('Authorization') === 'Bearer b')
          return jsonResponse('ok')
        return String(input).endsWith('/slow') ? waiting : jsonResponse({}, 401)
      },
    })
    http.setTokens(sampleAuth('a', 'r'))
    const slow = http.request('/slow')
    await http.request('/fast')
    finish(jsonResponse({}, 401))
    expect(await slow).toBe('ok')
    expect(count).toBe(1)
  })
  test('Bỏ cả dữ liệu thành công của phiên trước', async () => {
    const http = createHttpClient({ fetcher: async () => jsonResponse({ id: 1 }) })
    http.setTokens(sampleAuth('a', 'r'))
    const pending = http.request('/users/me')
    http.setTokens(null)
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  })
  test('ghép URL không lặp /api và giữ %2B cho offset dương', () => {
    expect(resolveBaseUrl('http://127.0.0.1:8000/api/')).toBe('http://127.0.0.1:8000/api')
    expect(
      buildUrl('http://127.0.0.1:8000/api', '/api/events', {
        from: '2026-12-14T00:00:00+07:00',
        to: '2026-12-21T00:00:00+07:00',
        maNhom: undefined,
      }),
    ).toBe(
      'http://127.0.0.1:8000/api/events?from=2026-12-14T00%3A00%3A00%2B07%3A00&to=2026-12-21T00%3A00%3A00%2B07%3A00',
    )
  })

  test('204 No Content trả undefined và không đọc body JSON', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }))
    const http = createHttpClient({ baseUrl: 'http://test/api', fetcher })
    const result = await http.request<void>('/events/1', { method: 'DELETE' })
    expect(result).toBeUndefined()
  })

  test('3 request song song gặp 401 chỉ gọi POST /auth/refresh đúng 1 lần rồi retry', async () => {
    let refreshCalls = 0
    const onSessionUpdate = vi.fn()
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input)
      const headers = new Headers(init?.headers)
      if (url.endsWith('/auth/refresh')) {
        refreshCalls++
        await new Promise((r) => setTimeout(r, 20))
        expect(headers.get('Authorization')).toBeNull()
        return jsonResponse(sampleAuth('new-access', 'new-refresh'), 200)
      }
      if (headers.get('Authorization') === 'Bearer old-access') {
        return jsonResponse(
          { status: 401, title: 'Unauthorized', detail: 'Token hết hạn', maLoi: 'CHUA_XAC_THUC' },
          401,
          'application/problem+json',
        )
      }
      return jsonResponse({ ok: url }, 200)
    })

    const http = createHttpClient({
      baseUrl: 'http://test/api',
      fetcher,
      onSessionUpdate,
    })
    http.setTokens({
      accessToken: 'old-access',
      refreshToken: 'old-refresh',
      hetHanLuc: '2026-12-25T00:00:00Z',
    })

    const results = await Promise.all([
      http.request<{ ok: string }>('/users/me'),
      http.request<{ ok: string }>('/groups'),
      http.request<{ ok: string }>('/notes'),
    ])
    expect(refreshCalls).toBe(1)
    expect(onSessionUpdate).toHaveBeenCalledTimes(1)
    expect(http.getTokens()?.accessToken).toBe('new-access')
    expect(http.getTokens()?.refreshToken).toBe('new-refresh')
    expect(results.map((r) => r.ok)).toEqual([
      'http://test/api/users/me',
      'http://test/api/groups',
      'http://test/api/notes',
    ])
  })

  test('401 tại /auth/login và /auth/refresh KHÔNG kích hoạt refresh', async () => {
    const onExpired = vi.fn()
    const fetcher = vi.fn<typeof fetch>(async () =>
      jsonResponse(
        { status: 401, title: 'Unauthorized', detail: 'Sai thông tin', maLoi: 'CHUA_XAC_THUC' },
        401,
        'application/problem+json',
      ),
    )
    const http = createHttpClient({ baseUrl: 'http://test/api', fetcher, onExpired })
    http.setTokens({ accessToken: 'a', refreshToken: 'r', hetHanLuc: '2026-12-25T00:00:00Z' })

    await expect(
      http.request('/auth/login', { method: 'POST', body: {}, auth: false }),
    ).rejects.toMatchObject({ status: 401 })
    await expect(
      http.request('/auth/refresh', { method: 'POST', body: { refreshToken: 'r' }, auth: false }),
    ).rejects.toMatchObject({ status: 401 })
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(onExpired).not.toHaveBeenCalled()
  })

  test('refresh thất bại sẽ xóa token và gọi onExpired', async () => {
    const onExpired = vi.fn()
    const fetcher = vi.fn<typeof fetch>(async () =>
      jsonResponse(
        { status: 401, title: 'Unauthorized', detail: 'Hết hạn', maLoi: 'CHUA_XAC_THUC' },
        401,
        'application/problem+json',
      ),
    )
    const http = createHttpClient({ baseUrl: 'http://test/api', fetcher, onExpired })
    http.setTokens({ accessToken: 'a', refreshToken: 'r', hetHanLuc: '2026-12-25T00:00:00Z' })

    await expect(http.request('/users/me')).rejects.toMatchObject({
      status: 401,
      maLoi: 'CHUA_XAC_THUC',
    })
    expect(http.getTokens()).toBeNull()
    expect(onExpired).toHaveBeenCalledTimes(1)
  })

  test('đủ 8 mã HTTP lỗi gồm body rỗng và body HTML không phải JSON', async () => {
    const statuses = [400, 401, 403, 404, 409, 422, 500, 502]
    for (const status of statuses) {
      const emptyFetch = vi.fn<typeof fetch>(async () => new Response(null, { status }))
      const htmlFetch = vi.fn<typeof fetch>(
        async () => new Response('<html>bad gateway</html>', { status }),
      )
      const httpEmpty = createHttpClient({ baseUrl: 'http://test/api', fetcher: emptyFetch })
      const httpHtml = createHttpClient({ baseUrl: 'http://test/api', fetcher: htmlFetch })

      const errEmpty = await httpEmpty.request('/events').catch((e: unknown) => e)
      const errHtml = await httpHtml.request('/events').catch((e: unknown) => e)
      expect(
        isProblem(errEmpty) && errEmpty.status === status && message(errEmpty).length > 0,
      ).toBe(true)
      expect(isProblem(errHtml) && errHtml.status === status && message(errHtml).length > 0).toBe(
        true,
      )
    }
  })

  test('lỗi mạng ném Error thường, không phải ProblemDetails (để reconcile)', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => {
      throw new TypeError('Failed to fetch')
    })
    const http = createHttpClient({ baseUrl: 'http://test/api', fetcher })
    await expect(http.request('/events')).rejects.toSatisfy(
      (err: unknown) => err instanceof Error && !isProblem(err),
    )
  })

  test('restoreSession gộp lời gọi StrictMode (song song và sau khi xong) thành 1 POST', async () => {
    const onSessionUpdate = vi.fn()
    const onExpired = vi.fn()
    let refreshCalls = 0
    const fetcher = vi.fn<typeof fetch>(async () => {
      refreshCalls++
      await new Promise((r) => setTimeout(r, 15))
      return jsonResponse(sampleAuth('a2', 'r2'), 200)
    })
    const http = createHttpClient({ baseUrl: 'http://test/api', fetcher, onSessionUpdate, onExpired })

    const [first, second] = await Promise.all([
      http.restoreSession('r1'),
      http.restoreSession('r1'),
    ])
    const third = await http.restoreSession('r1')
    expect(refreshCalls).toBe(1)
    expect(first.refreshToken).toBe('r2')
    expect(second.refreshToken).toBe('r2')
    expect(third.refreshToken).toBe('r2')
    expect(http.getTokens()?.accessToken).toBe('a2')
    expect(http.getTokens()?.refreshToken).toBe('r2')
    expect(onSessionUpdate).toHaveBeenCalledTimes(1)
    expect(onExpired).not.toHaveBeenCalled()
  })

  for (const status of [200, 401])
    test('restoreSession bị hủy nếu đổi phiên (' + status + ') giữa chừng', async () => {
      const onSessionUpdate = vi.fn()
      const onExpired = vi.fn()
      let finish!: (r: Response) => void
      const waiting = new Promise<Response>((resolve) => {
        finish = resolve
      })
      const http = createHttpClient({
        baseUrl: 'http://test/api',
        fetcher: async () => waiting,
        onSessionUpdate,
        onExpired,
      })
      const pending = http.restoreSession('r1')
      http.setTokens(status === 401 ? sampleAuth('new-a', 'new-r') : null)
      finish(jsonResponse(sampleAuth('late-a', 'late-r'), status))
      await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
      expect(http.getTokens()?.accessToken).toBe(status === 401 ? 'new-a' : undefined)
      expect(onSessionUpdate).not.toHaveBeenCalled()
      expect(onExpired).not.toHaveBeenCalled()
    })

  test('restoreSession lỗi 401 không gọi onExpired và cho phép thử lại', async () => {
    const onExpired = vi.fn()
    let calls = 0
    const fetcher = vi.fn<typeof fetch>(async () => {
      calls++
      return calls === 1
        ? jsonResponse({ status: 401, title: 'Unauthorized', maLoi: 'CHUA_XAC_THUC' }, 401)
        : jsonResponse(sampleAuth('a2', 'r2'), 200)
    })
    const http = createHttpClient({ baseUrl: 'http://test/api', fetcher, onExpired })

    await expect(http.restoreSession('r1')).rejects.toMatchObject({
      status: 401,
      maLoi: 'CHUA_XAC_THUC',
    })
    expect(http.getTokens()).toBeNull()
    expect(onExpired).not.toHaveBeenCalled()

    const retried = await http.restoreSession('r1')
    expect(calls).toBe(2)
    expect(retried.accessToken).toBe('a2')
    expect(http.getTokens()?.refreshToken).toBe('r2')
  })
})
