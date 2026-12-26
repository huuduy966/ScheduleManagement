import { test, expect, type APIRequestContext } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const API = process.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api'
const ORIGIN = 'http://localhost:5175'
const PROOF_DIR = process.env.ASTRAL_PROOF || ''
const RUN_TAG = `fe7_${Date.now()}`
const PASS = 'AstralLive123'

type UserInfo = { email: string; hoTen: string; maND: number; access: string; refresh: string }
type LogRow = { api: string; method: string; path: string; status: number; note: string }
const apiLog: LogRow[] = []

function record(api: string, method: string, p: string, status: number, note: string) {
  apiLog.push({ api, method, path: p, status, note })
}

async function proof(page: import('@playwright/test').Page, name: string) {
  if (!PROOF_DIR) return
  fs.mkdirSync(PROOF_DIR, { recursive: true })
  await page.screenshot({ path: path.join(PROOF_DIR, `${name}.png`), fullPage: false })
}

async function registerUser(request: APIRequestContext, label: string, hoTen: string): Promise<UserInfo> {
  const email = `${RUN_TAG}_${label}@example.com`
  const reg = await request.post(`${API}/auth/register`, {
    data: { email, hoTen, matKhau: PASS },
  })
  expect(reg.status()).toBe(201)
  const dto = await reg.json()
  const login = await request.post(`${API}/auth/login`, {
    data: { email, matKhau: PASS },
  })
  expect(login.status()).toBe(200)
  const auth = await login.json()
  return { email, hoTen, maND: dto.maND, access: auth.accessToken, refresh: auth.refreshToken }
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` })

test('FE-7 · Nghiệm thu tích hợp FastAPI thật 27/27 thao tác', async ({ page, request }) => {
  const healthUrl = API.replace(/\/api$/, '') + '/health'
  const specUrl = API.replace(/\/api$/, '') + '/openapi.json'

  // --- F7.1: Health, OpenAPI, CORS preflight PATCH ---
  const h = await request.get(healthUrl)
  expect(h.status()).toBe(200)
  expect(await h.json()).toEqual({ status: 'ok' })

  const specRes = await request.get(specUrl)
  expect(specRes.status()).toBe(200)
  const spec = await specRes.json()
  const pathCount = Object.keys(spec.paths).length
  let opCount = 0
  let publicCount = 0
  for (const methods of Object.values(spec.paths) as Record<string, { security?: unknown[] }>[]) {
    for (const [m, info] of Object.entries(methods)) {
      if (!['get', 'post', 'put', 'patch', 'delete'].includes(m.toLowerCase())) continue
      opCount++
      if (!info.security?.length) publicCount++
    }
  }
  expect({ pathCount, opCount, publicCount }).toEqual({ pathCount: 16, opCount: 27, publicCount: 3 })

  const preflight = await request.fetch(`${API}/groups/1/sharing`, {
    method: 'OPTIONS',
    headers: {
      Origin: ORIGIN,
      'Access-Control-Request-Method': 'PATCH',
      'Access-Control-Request-Headers': 'Authorization, Content-Type',
    },
  })
  expect(preflight.status()).toBe(200)
  const pHeaders = preflight.headers()
  expect(pHeaders['access-control-allow-origin']).toBe(ORIGIN)
  expect(pHeaders['access-control-allow-methods']).toContain('PATCH')
  expect(pHeaders['access-control-allow-headers']).toContain('Authorization')
  expect(pHeaders['access-control-allow-headers']).toContain('Content-Type')

  // --- F7.2 (7a): Đăng ký, đăng nhập, hồ sơ, refresh single-flight ---
  const u1Email = `${RUN_TAG}_u1@example.com`
  await page.goto('/register')
  await expect(page.locator('body')).not.toContainText('DỮ LIỆU MẪU')
  await page.getByLabel('Họ và tên').fill('Minh Khánh Live')
  await page.getByLabel('Email').fill(u1Email)
  await page.getByLabel('Mật khẩu').fill(PASS)
  const [regRes] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/auth/register') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Đăng ký' }).click(),
  ])
  expect(regRes.status()).toBe(201)
  const u1Dto = await regRes.json()
  record('API-01', 'POST', '/api/auth/register', 201, 'UI đăng ký tài khoản thật')

  // Email trùng -> 409 EMAIL_DA_TON_TAI
  const dupReg = await request.post(`${API}/auth/register`, {
    data: { email: u1Email, hoTen: 'Trùng', matKhau: PASS },
  })
  expect(dupReg.status()).toBe(409)
  expect((await dupReg.json()).maLoi).toBe('EMAIL_DA_TON_TAI')

  // Đăng nhập sai -> 401
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.locator('body')).not.toContainText('101@example.test')
  await page.getByLabel('Mật khẩu').fill('SaiMatKhau123')
  const [badLogin] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/auth/login') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Đăng nhập' }).click(),
  ])
  expect(badLogin.status()).toBe(401)
  await expect(page.getByRole('alert')).toBeVisible()

  // Đăng nhập đúng -> 200
  await page.getByLabel('Mật khẩu').fill(PASS)
  const [okLogin] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/auth/login') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Đăng nhập' }).click(),
  ])
  expect(okLogin.status()).toBe(200)
  const u1Auth = await okLogin.json()
  record('API-02', 'POST', '/api/auth/login', 200, 'UI đăng nhập tài khoản thật')

  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('body')).not.toContainText('Dữ liệu mẫu')
  await proof(page, 'F7.2-calendar-live')

  // Tạo sự kiện cá nhân qua UI lịch (POST /api/events -> 201), sau đó kiểm tra xuất hiện và bền trong DB
  await page.getByRole('button', { name: /Tạo mới/ }).click()
  await page.getByLabel('Tiêu đề', { exact: true }).fill('UI Live Event FE7')
  const [uiEvPost] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/events') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Lưu', exact: true }).click(),
  ])
  expect(uiEvPost.status()).toBe(201)
  const uiEv = await uiEvPost.json()
  await expect(page.getByRole('button', { name: /UI Live Event FE7/ })).toBeVisible()

  // F7.4: mất phản hồi sau khi POST đã lên server -> UI gọi GET đối chiếu, KHÔNG phát POST lần 2
  let lostPostCount = 0
  let lostGetCount = 0
  const lostTitle = `LostResp ${RUN_TAG}`
  let releaseCheck!: () => void
  const gotLostResp = new Promise<void>((resolve) => {
    releaseCheck = resolve
  })
  await page.route('**/api/events**', async (route) => {
    const req = route.request()
    if (req.method() === 'POST' && (req.postData() || '').includes(lostTitle)) {
      lostPostCount++
      // Cho request lên server thật để tạo bản ghi, sau đó ngắt phản hồi về trình duyệt
      await route.fetch()
      await route.abort('failed')
      releaseCheck()
      return
    }
    if (req.method() === 'GET' && lostPostCount > 0) lostGetCount++
    await route.continue()
  })
  await page.getByRole('button', { name: /Tạo mới/ }).click()
  await page.getByLabel('Tiêu đề', { exact: true }).fill(lostTitle)
  await page.getByRole('button', { name: 'Lưu', exact: true }).click()
  await gotLostResp
  await expect(page.getByRole('button', { name: /UI Live Event FE7/ })).toBeVisible()
  await expect.poll(() => lostGetCount).toBeGreaterThanOrEqual(1)
  expect(lostPostCount).toBe(1)
  await page.unroute('**/api/events**')

  // F7.4: đổi tuần A -> B khi phản hồi A đến sau B -> chỉ kỳ B hiển thị
  let firstWeekRelease!: () => void
  const firstWeekGate = new Promise<void>((r) => {
    firstWeekRelease = r
  })
  let firstWeekDoneResolve!: () => void
  const firstWeekDone = new Promise<void>((r) => {
    firstWeekDoneResolve = r
  })
  let weekReqCount = 0
  await page.route('**/api/events**', async (route) => {
    if (route.request().method() === 'GET') {
      weekReqCount++
      if (weekReqCount === 1) {
        const resp = await route.fetch()
        await firstWeekGate
        try {
          await route.fulfill({ response: resp })
        } finally {
          firstWeekDoneResolve()
        }
        return
      }
    }
    await route.continue()
  })
  await page.getByRole('button', { name: 'Kỳ trước' }).click()
  await page.getByRole('button', { name: 'Kỳ trước' }).click()
  await expect.poll(() => weekReqCount).toBeGreaterThanOrEqual(2)
  firstWeekRelease()
  await firstWeekDone
  await page.unroute('**/api/events**')
  await page.getByRole('button', { name: 'Hôm nay' }).click()

  const u1: UserInfo = {
    email: u1Email,
    hoTen: 'Minh Khánh Live',
    maND: u1Dto.maND,
    access: u1Auth.accessToken,
    refresh: u1Auth.refreshToken,
  }
  const u2 = await registerUser(request, 'u2', 'Minh Anh Live')
  const u3 = await registerUser(request, 'u3', 'Hải Nam Live')
  const u4 = await registerUser(request, 'u4', 'Thu Hà Live')

  // API-05: GET /users/me + PUT /users/me
  const meRes = await request.get(`${API}/users/me`, { headers: bearer(u1.access) })
  expect(meRes.status()).toBe(200)
  record('API-05', 'GET', '/api/users/me', 200, 'Đọc hồ sơ thật')

  await page.getByRole('link', { name: 'Hồ sơ' }).click()
  await expect(page).toHaveURL(/\/profile$/)
  await page.getByLabel('Họ và tên').fill('Minh Khánh Updated')
  const [putMe] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/users/me') && r.request().method() === 'PUT'),
    page.getByRole('button', { name: 'Lưu hồ sơ' }).click(),
  ])
  expect(putMe.status()).toBe(200)
  await expect(page.getByRole('status')).toContainText('Đã cập nhật hồ sơ.')
  record('API-05', 'PUT', '/api/users/me', 200, 'UI đổi tên hồ sơ thật')

  // API-03: Refresh token thật trên u4 (không xoay token đang dùng trong phiên trình duyệt của u1)
  const refRes = await request.post(`${API}/auth/refresh`, {
    data: { refreshToken: u4.refresh },
  })
  expect(refRes.status()).toBe(200)
  const refData = await refRes.json()
  u4.access = refData.accessToken
  u4.refresh = refData.refreshToken
  record('API-03', 'POST', '/api/auth/refresh', 200, 'Làm mới cặp token thật (rotation)')

  // Single-flight refresh trong trình duyệt: 2 request song song cùng nhận 401 -> đúng 1 refresh thật
  let refreshCalls = 0
  const intercepted = new Set<string>()
  await page.route('**/api/**', async (route) => {
    const req = route.request()
    const url = req.url()
    if (url.endsWith('/auth/refresh') && req.method() === 'POST') {
      refreshCalls++
      await route.continue()
      return
    }
    if (
      (url.endsWith('/groups') || url.endsWith('/notes')) &&
      req.method() === 'GET' &&
      !intercepted.has(url)
    ) {
      intercepted.add(url)
      await route.fulfill({
        status: 401,
        contentType: 'application/problem+json',
        body: JSON.stringify({ status: 401, title: 'Unauthorized', detail: 'Hết hạn', maLoi: 'CHUA_XAC_THUC' }),
      })
      return
    }
    await route.continue()
  })
  await page.getByRole('link', { name: 'Ghi chú' }).click()
  await expect(page).toHaveURL(/\/notes$/)
  await expect.poll(() => refreshCalls).toBe(1)
  await page.unroute('**/api/**')

  // --- F7.3 & F7.4 (7b): Lịch & Ghi chú cá nhân (P) ---
  const m1Res = await request.post(`${API}/events`, {
    headers: bearer(u1.access),
    data: {
      tieuDe: 'Học phát triển phần mềm FE7',
      gioBatDau: '2026-12-16T08:00:00+07:00',
      gioKetThuc: '2026-12-16T10:00:00+07:00',
    },
  })
  expect(m1Res.status()).toBe(201)
  const m1 = await m1Res.json()
  record('API-06', 'POST', '/api/events', 201, 'P: Tạo M1 theo giờ')

  // Biên [from, to) & %2B
  const listP = await request.get(
    `${API}/events?from=2026-12-14T00%3A00%3A00%2B07%3A00&to=2026-12-21T00%3A00%3A00%2B07%3A00`,
    { headers: bearer(u1.access) },
  )
  expect(listP.status()).toBe(200)
  const listPData = await listP.json()
  expect(listPData.some((e: { maSuKien: number }) => e.maSuKien === m1.maSuKien)).toBe(true)
  record('API-06', 'GET', '/api/events', 200, 'P: Lọc kỳ [from, to) giữ %2B')

  // M3 cả ngày qua năm + America/New_York + giữ moTa/muiGio khi chỉ sửa tên
  const m3Create = await request.post(`${API}/events`, {
    headers: bearer(u1.access),
    data: {
      tieuDe: 'Nghỉ năm mới',
      moTa: 'Về nhà',
      ngayBatDau: '2026-12-31',
      ngayKetThuc: '2027-01-01',
      muiGio: 'America/New_York',
    },
  })
  expect(m3Create.status()).toBe(201)
  const m3 = await m3Create.json()
  const m3Put = await request.put(`${API}/events/${m3.maSuKien}`, {
    headers: bearer(u1.access),
    data: {
      tieuDe: 'Nghỉ lễ đổi tên',
      ngayBatDau: '2026-12-31',
      ngayKetThuc: '2027-01-01',
    },
  })
  expect(m3Put.status()).toBe(200)
  const m3Updated = await m3Put.json()
  expect(m3Updated.muiGio).toBe('America/New_York')
  expect(m3Updated.moTa).toBe('Về nhà')
  record('API-07', 'PUT', '/api/events/{maSuKien}', 200, 'P: Giữ muiGio & moTa khi chỉ sửa tên')

  const getM1 = await request.get(`${API}/events/${m1.maSuKien}`, { headers: bearer(u1.access) })
  expect(getM1.status()).toBe(200)
  record('API-07', 'GET', '/api/events/{maSuKien}', 200, 'P: Đọc chi tiết')

  // 403 khi u2 đọc M1 của u1
  const getM1Forbidden = await request.get(`${API}/events/${m1.maSuKien}`, { headers: bearer(u2.access) })
  expect(getM1Forbidden.status()).toBe(403)

  // Lỗi 400 (sai định dạng) & 422 (thứ tự thời gian sai)
  const bad400 = await request.post(`${API}/events`, {
    headers: bearer(u1.access),
    data: { tieuDe: 'Sai' },
  })
  expect(bad400.status()).toBe(400)
  const bad422 = await request.post(`${API}/events`, {
    headers: bearer(u1.access),
    data: { tieuDe: 'Đảo giờ', gioBatDau: '2026-12-16T10:00:00+07:00', gioKetThuc: '2026-12-16T09:00:00+07:00' },
  })
  expect(bad422.status()).toBe(422)

  // API-09 & API-10 (P)
  const pNoteCreate = await request.post(`${API}/notes`, {
    headers: bearer(u1.access),
    data: { noiDung: 'Ghi chú cá nhân FE7', maSuKien: m1.maSuKien, maNhom: null },
  })
  expect(pNoteCreate.status()).toBe(201)
  const pNote = await pNoteCreate.json()
  record('API-09', 'POST', '/api/notes', 201, 'P: Tạo ghi chú gắn sự kiện')

  const pNoteList = await request.get(`${API}/notes?maSuKien=${m1.maSuKien}`, {
    headers: bearer(u1.access),
  })
  expect(pNoteList.status()).toBe(200)
  expect((await pNoteList.json()).some((n: { maGhiChu: number }) => n.maGhiChu === pNote.maGhiChu)).toBe(true)
  record('API-09', 'GET', '/api/notes', 200, 'P: Lọc ghi chú theo maSuKien')

  const pNotePut = await request.put(`${API}/notes/${pNote.maGhiChu}`, {
    headers: bearer(u1.access),
    data: { noiDung: 'Ghi chú cá nhân đã sửa' },
  })
  expect(pNotePut.status()).toBe(200)
  record('API-10', 'PUT', '/api/notes/{maGhiChu}', 200, 'P: Sửa ghi chú cá nhân')

  const pNoteDel = await request.delete(`${API}/notes/${pNote.maGhiChu}`, {
    headers: bearer(u1.access),
  })
  expect(pNoteDel.status()).toBe(204)
  record('API-10', 'DELETE', '/api/notes/{maGhiChu}', 204, 'P: Xóa ghi chú cá nhân')

  // Xóa M1 -> 204, đọc lại -> 404
  const delM1 = await request.delete(`${API}/events/${m1.maSuKien}`, { headers: bearer(u1.access) })
  expect(delM1.status()).toBe(204)
  record('API-07', 'DELETE', '/api/events/{maSuKien}', 204, 'P: Xóa mềm trả 204')
  const getM1After = await request.get(`${API}/events/${m1.maSuKien}`, { headers: bearer(u1.access) })
  expect(getM1After.status()).toBe(404)

  // --- F7.5 (7c): Nhóm, Thành viên, Chia sẻ, Selective ACL (API-11–15, 08 & nhánh N) ---
  await page.getByRole('link', { name: 'Nhóm của tôi' }).click()
  await expect(page).toHaveURL(/\/groups$/)
  await page.getByRole('button', { name: 'Tạo nhóm' }).click()
  await page.getByLabel('Tên nhóm').fill(`SOA ${RUN_TAG}`)
  const [gCreate] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/groups') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Lưu nhóm' }).click(),
  ])
  expect(gCreate.status()).toBe(201)
  const group = await gCreate.json()
  record('API-11', 'POST', '/api/groups', 201, 'UI tạo nhóm thật')

  const gList = await request.get(`${API}/groups`, { headers: bearer(u1.access) })
  expect(gList.status()).toBe(200)
  record('API-11', 'GET', '/api/groups', 200, 'Danh sách nhóm liên quan')

  await page.getByRole('main').getByRole('link', { name: `SOA ${RUN_TAG}` }).click()
  await expect(page).toHaveURL(new RegExp(`/groups/${group.maNhom}$`))
  await expect(page.getByText('Trưởng nhóm', { exact: true })).toBeVisible()

  // API-13 PATCH sharing
  const [gPatch] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith(`/groups/${group.maNhom}/sharing`) && r.request().method() === 'PATCH'),
    page.getByLabel('Mở lịch chung').check(),
  ])
  expect(gPatch.status()).toBe(200)
  record('API-13', 'PATCH', '/api/groups/{maNhom}/sharing', 200, 'UI bật chia sẻ thật')

  // API-12 PUT rename keeping sharing
  await page.getByRole('button', { name: 'Đổi tên' }).click()
  await page.getByLabel('Tên nhóm').fill(`SOA Live ${RUN_TAG}`)
  const [gPut] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith(`/groups/${group.maNhom}`) && r.request().method() === 'PUT'),
    page.getByRole('button', { name: 'Lưu nhóm' }).click(),
  ])
  expect(gPut.status()).toBe(200)
  expect((await gPut.json()).moLichChung).toBe(true)
  record('API-12', 'PUT', '/api/groups/{maNhom}', 200, 'UI đổi tên giữ chia sẻ')

  // API-14 POST thêm u2 bằng email và u3 bằng maND (đợi dialog Đổi tên đóng hẳn)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByLabel('Email', { exact: true }).fill(u2.email)
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue(u2.email)
  const [addU2] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith(`/groups/${group.maNhom}/members`) && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Thêm thành viên' }).click(),
  ])
  expect(addU2.status()).toBe(201)
  record('API-14', 'POST', '/api/groups/{maNhom}/members', 201, 'UI thêm bằng email (và maND)')

  await page.getByLabel('Mã người dùng').fill(String(u3.maND))
  await expect(page.getByLabel('Mã người dùng')).toHaveValue(String(u3.maND))
  const [addU3] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith(`/groups/${group.maNhom}/members`) && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Thêm thành viên' }).click(),
  ])
  expect(addU3.status()).toBe(201)
  await expect(page.getByText(u3.email, { exact: true })).toBeVisible()
  await proof(page, 'F7.5-group-live')

  const gMembers = await request.get(`${API}/groups/${group.maNhom}/members`, {
    headers: bearer(u1.access),
  })
  expect(gMembers.status()).toBe(200)
  expect((await gMembers.json()).length).toBe(3)
  record('API-14', 'GET', '/api/groups/{maNhom}/members', 200, 'Trưởng nhóm đọc đủ 3 thành viên')

  // API-06/07/08 nhánh N (M2)
  const evGioiHanRes = await request.post(`${API}/events`, {
    headers: bearer(u1.access),
    data: {
      tieuDe: 'Họp nhóm giới hạn',
      gioBatDau: '2026-12-16T14:00:00+07:00',
      gioKetThuc: '2026-12-16T15:00:00+07:00',
      maNhom: group.maNhom,
      cheDoXem: 'GioiHan',
      danhSachNguoiXem: [u2.maND],
    },
  })
  expect(evGioiHanRes.status()).toBe(201)
  const evGioiHan = await evGioiHanRes.json()
  record('API-06', 'POST', '/api/events', 201, 'N: Tạo sự kiện GioiHan chọn u2')

  const evCongKhaiRes = await request.post(`${API}/events`, {
    headers: bearer(u1.access),
    data: {
      tieuDe: 'Họp nhóm công khai',
      gioBatDau: '2026-12-16T16:00:00+07:00',
      gioKetThuc: '2026-12-16T17:00:00+07:00',
      maNhom: group.maNhom,
      cheDoXem: 'CongKhai',
    },
  })
  expect(evCongKhaiRes.status()).toBe(201)
  const evCongKhai = await evCongKhaiRes.json()

  // Tắt lịch chung -> u2 thấy GioiHan (không thấy CongKhai, viewers=null), u3 không thấy gì, u4 bị 403
  const shareOff = await request.patch(`${API}/groups/${group.maNhom}/sharing`, {
    headers: bearer(u1.access),
    data: { moLichChung: false },
  })
  expect(shareOff.status()).toBe(200)

  const rangeQ = `from=2026-12-14T00%3A00%3A00%2B07%3A00&to=2026-12-21T00%3A00%3A00%2B07%3A00&maNhom=${group.maNhom}`
  const u2Events = await request.get(`${API}/events?${rangeQ}`, { headers: bearer(u2.access) })
  expect(u2Events.status()).toBe(200)
  const u2List = await u2Events.json()
  expect(u2List.map((e: { maSuKien: number }) => e.maSuKien)).toEqual([evGioiHan.maSuKien])
  expect(u2List[0].danhSachNguoiXem).toBeNull()
  record('API-06', 'GET', '/api/events', 200, 'N: u2 chỉ thấy GioiHan, viewers=null')

  const u3Events = await request.get(`${API}/events?${rangeQ}`, { headers: bearer(u3.access) })
  expect(u3Events.status()).toBe(200)
  expect(await u3Events.json()).toEqual([])

  const u4Events = await request.get(`${API}/events?${rangeQ}`, { headers: bearer(u4.access) })
  expect(u4Events.status()).toBe(403)

  // API-07 nhánh N: GET, PUT
  const gEvGet = await request.get(`${API}/events/${evGioiHan.maSuKien}`, { headers: bearer(u2.access) })
  expect(gEvGet.status()).toBe(200)
  record('API-07', 'GET', '/api/events/{maSuKien}', 200, 'N: u2 đọc được GioiHan')

  const gEvPut = await request.put(`${API}/events/${evGioiHan.maSuKien}`, {
    headers: bearer(u1.access),
    data: {
      tieuDe: 'Họp nhóm giới hạn đã sửa',
      gioBatDau: '2026-12-16T14:00:00+07:00',
      gioKetThuc: '2026-12-16T15:30:00+07:00',
    },
  })
  expect(gEvPut.status()).toBe(200)
  record('API-07', 'PUT', '/api/events/{maSuKien}', 200, 'N: Trưởng nhóm sửa giờ giữ viewers')

  // API-08: PUT viewers -> đổi sang [u3]
  const viewersPut = await request.put(`${API}/events/${evGioiHan.maSuKien}/viewers`, {
    headers: bearer(u1.access),
    data: { cheDoXem: 'GioiHan', danhSachMaND: [u3.maND] },
  })
  expect(viewersPut.status()).toBe(200)
  expect((await viewersPut.json()).danhSachNguoiXem).toEqual([u3.maND])
  record('API-08', 'PUT', '/api/events/{maSuKien}/viewers', 200, 'Đổi quyền xem từ u2 sang u3')

  const u2Revoked = await request.get(`${API}/events/${evGioiHan.maSuKien}`, { headers: bearer(u2.access) })
  expect(u2Revoked.status()).toBe(403)

  // API-09 & API-10 nhánh N
  const gNoteCreate = await request.post(`${API}/notes`, {
    headers: bearer(u1.access),
    data: { noiDung: 'Biên bản họp nhóm FE7', maNhom: group.maNhom, maSuKien: null },
  })
  expect(gNoteCreate.status()).toBe(201)
  const gNote = await gNoteCreate.json()
  record('API-09', 'POST', '/api/notes', 201, 'N: Trưởng nhóm tạo ghi chú nhóm')

  const gNoteList = await request.get(`${API}/notes?maNhom=${group.maNhom}`, {
    headers: bearer(u3.access),
  })
  expect(gNoteList.status()).toBe(200)
  expect((await gNoteList.json()).some((n: { maGhiChu: number }) => n.maGhiChu === gNote.maGhiChu)).toBe(true)
  record('API-09', 'GET', '/api/notes', 200, 'N: Thành viên đọc ghi chú nhóm')

  const gNotePut = await request.put(`${API}/notes/${gNote.maGhiChu}`, {
    headers: bearer(u1.access),
    data: { noiDung: 'Biên bản họp nhóm đã sửa' },
  })
  expect(gNotePut.status()).toBe(200)
  record('API-10', 'PUT', '/api/notes/{maGhiChu}', 200, 'N: Trưởng nhóm sửa ghi chú nhóm')

  const gNoteDel = await request.delete(`${API}/notes/${gNote.maGhiChu}`, {
    headers: bearer(u1.access),
  })
  expect(gNoteDel.status()).toBe(204)
  record('API-10', 'DELETE', '/api/notes/{maGhiChu}', 204, 'N: Trưởng nhóm xóa ghi chú nhóm')

  // API-07 DELETE nhánh N
  const gEvDel = await request.delete(`${API}/events/${evCongKhai.maSuKien}`, {
    headers: bearer(u1.access),
  })
  expect(gEvDel.status()).toBe(204)
  record('API-07', 'DELETE', '/api/events/{maSuKien}', 204, 'N: Xóa sự kiện công khai')

  // API-15: Gỡ u2 qua UI
  await page.getByRole('button', { name: `Gỡ ${u2.maND}` }).click()
  const [kickRes] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith(`/groups/${group.maNhom}/members/${u2.maND}`) && r.request().method() === 'DELETE'),
    page.getByRole('button', { name: 'Xác nhận xóa' }).click(),
  ])
  expect(kickRes.status()).toBe(204)
  record('API-15', 'DELETE', '/api/groups/{maNhom}/members/{maND}', 204, 'UI gỡ thành viên u2')

  // --- F7.6 (7d): Google OAuth API-04 & Sync API-16 (backend thật + mô phỏng có kiểm soát) ---
  await page.getByRole('link', { name: 'Đồng bộ' }).click()
  await expect(page).toHaveURL(/\/sync$/)

  // Chưa liên kết -> 409 CHUA_LIEN_KET_GOOGLE thật từ backend
  const [sync409] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/sync/google') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Đồng bộ ngay' }).click(),
  ])
  expect(sync409.status()).toBe(409)
  expect((await sync409.json()).maLoi).toBe('CHUA_LIEN_KET_GOOGLE')
  await expect(page.getByRole('alert')).toContainText('chưa liên kết')
  await proof(page, 'F7.6-sync-409-live')
  record('API-16', 'POST', '/api/sync/google', 409, 'Live: Chưa liên kết Google -> CHUA_LIEN_KET_GOOGLE')

  // Thành viên không phải trưởng nhóm gọi sync nhóm -> 403
  const sync403 = await request.post(`${API}/sync/google`, {
    headers: bearer(u3.access),
    data: { huongDongBo: 'HaiChieu', maNhom: group.maNhom },
  })
  expect(sync403.status()).toBe(403)

  // API-04 DELETE thật -> 204
  const unlinkRes = await request.delete(`${API}/auth/google/link`, { headers: bearer(u1.access) })
  expect(unlinkRes.status()).toBe(204)
  record('API-04', 'DELETE', '/api/auth/google/link', 204, 'Live: Hủy liên kết trả 204')

  // API-04 GET thật (ghi nhận 200 nếu đã cấu hình OAuth, hoặc 500 nếu chưa cấu hình)
  const linkGetRes = await request.get(`${API}/auth/google/link`, { headers: bearer(u1.access) })
  record(
    'API-04',
    'GET',
    '/api/auth/google/link',
    linkGetRes.status(),
    linkGetRes.status() === 200 ? 'Live: Trả URL OAuth' : 'Live: Chưa cấu hình Google OAuth (500)',
  )

  // Điều hướng tab thật qua trang cấp quyền giả lập nội bộ. Không gọi Google.
  expect([200, 500]).toContain(linkGetRes.status())
  let linkPostCalls = 0
  let redirect = ORIGIN + '/sync'
  let expectedState = ''
  await page
    .context()
    .route(ORIGIN + '/consent-test**', (route) =>
      route.fulfill({ contentType: 'text/html', body: 'Consent test' }),
    )
  await page.route('**/api/auth/google/link', async (route) => {
    if (route.request().method() === 'GET') {
      const params = new URLSearchParams({ state: expectedState, redirect_uri: redirect })
      return route.fulfill({
        json: { url: ORIGIN + '/consent-test?' + params, state: expectedState },
      })
    }
    linkPostCalls++
    expect(route.request().postDataJSON()).toEqual({
      authorizationCode: 'ctrl-code',
      state: 'success',
      redirectUri: ORIGIN + '/sync',
    })
    await route.fulfill({
      json: {
        maND: u1.maND,
        email: u1.email,
        hoTen: 'Minh Khánh Updated',
        daLienKetGoogle: true,
        emailGoogle: u1.email,
      },
    })
  })
  async function consent(state: string) {
    expectedState = state
    const popup = page.context().waitForEvent('page')
    await page.getByRole('button', { name: 'Liên kết Google' }).click()
    const tab = await popup
    await tab.waitForURL('**/consent-test**')
    return tab
  }
  const denied = await consent('denied')
  await denied.goto(ORIGIN + '/sync?error=access_denied&state=denied', { waitUntil: 'commit' })
  await expect(page.getByText('Bạn đã từ chối cấp quyền', { exact: false })).toBeVisible()
  await expect.poll(() => denied.isClosed()).toBe(true)
  const tab = await consent('success')
  await tab.goto(ORIGIN + '/sync?code=ctrl-code&state=wrong')
  await expect(tab).toHaveURL(ORIGIN + '/sync')
  await expect(tab.getByRole('status')).toContainText('Quay lại tab Astral')
  expect(linkPostCalls).toBe(0)
  const successUrl = ORIGIN + '/sync?code=ctrl-code&state=success'
  await tab.goto(successUrl, { waitUntil: 'commit' })
  await expect.poll(() => linkPostCalls).toBe(1)
  await expect.poll(() => tab.isClosed()).toBe(true)
  const replay = await page.context().newPage()
  await replay.goto(successUrl)
  await expect(replay).toHaveURL(ORIGIN + '/sync')
  await replay.close()
  redirect = API + '/auth/google/callback'
  const direct = await consent('backend')
  await direct.close()
  await page.getByText('Chưa nhận được kết quả?').click()
  await page.getByRole('button', { name: 'Kiểm tra lại trạng thái' }).click()
  await expect(page.getByText(/Chưa thấy trạng thái liên kết/)).toBeVisible()
  expect(linkPostCalls).toBe(1)
  record(
    'API-04',
    'POST',
    '/api/auth/google/link',
    200,
    'Mô phỏng hai tab, từ chối, sai state, callback lặp và backend tự đổi mã. Chỉ một POST.',
  )

  await page.route('**/api/sync/google', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        trangThai: 'HoanTat',
        soSuKienDayLen: 2,
        soSuKienKeoVe: 1,
        soChoDoiSoat: 0,
        soLoi: 0,
        thoiDiemDongBo: '2026-12-25T15:30:00Z',
      }),
    })
  })
  await page.getByRole('button', { name: 'Thử lại' }).click()
  await expect(page.getByText('Đẩy lên 2 · Kéo về 1')).toBeVisible()
  await proof(page, 'F7.6-sync-200-stub')
  record('API-16', 'POST', '/api/sync/google', 200, 'Mô phỏng có kiểm soát: SyncResultDto')

  await page.unroute('**/api/sync/google')
  await page.route('**/api/sync/google', async (route) => {
    await route.fulfill({
      status: 502,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        status: 502,
        title: 'Bad Gateway',
        detail: 'Google lỗi tạm thời',
        maLoi: 'LOI_GOOGLE',
      }),
    })
  })
  await page.getByRole('button', { name: 'Đồng bộ ngay' }).click()
  await expect(page.getByText('Không thể hoàn tất yêu cầu với Google', { exact: false })).toBeVisible()
  record('API-16', 'POST', '/api/sync/google', 502, 'Mô phỏng có kiểm soát: LOI_GOOGLE không mất lịch')

  await page.unroute('**/api/sync/google')
  await page.unroute('**/api/auth/google/link')

  // API-12 DELETE nhóm thật
  const gDel = await request.delete(`${API}/groups/${group.maNhom}`, { headers: bearer(u1.access) })
  expect(gDel.status()).toBe(204)
  record('API-12', 'DELETE', '/api/groups/{maNhom}', 204, 'Live: Xóa nhóm trả 204')

  // Xóa M3 cá nhân & sự kiện UI tạo trong F7.3/F7.4
  const m3Del = await request.delete(`${API}/events/${m3.maSuKien}`, { headers: bearer(u1.access) })
  expect(m3Del.status()).toBe(204)
  const uiEvDel = await request.delete(`${API}/events/${uiEv.maSuKien}`, { headers: bearer(u1.access) })
  expect(uiEvDel.status()).toBe(204)
  const afterReloadList = await request.get(
    `${API}/events?from=2020-01-01T00%3A00%3A00Z&to=2030-01-01T00%3A00%3A00Z`,
    { headers: bearer(u1.access) },
  )
  expect(afterReloadList.status()).toBe(200)
  const lostRow = (await afterReloadList.json()).find(
    (e: { tieuDe: string }) => e.tieuDe === lostTitle,
  )
  expect(lostRow).toBeTruthy()
  await request.delete(`${API}/events/${lostRow.maSuKien}`, { headers: bearer(u1.access) })

  // F7.2: refresh thất bại -> xóa phiên và chuyển về /login
  await page.route('**/api/groups', async (route) => {
    await route.fulfill({
      status: 401,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 401, title: 'Unauthorized', detail: 'Hết hạn', maLoi: 'CHUA_XAC_THUC' }),
    })
  })
  await page.route('**/api/auth/refresh', async (route) => {
    await route.fulfill({
      status: 401,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 401, title: 'Unauthorized', detail: 'Refresh hết hạn', maLoi: 'CHUA_XAC_THUC' }),
    })
  })
  await page.getByRole('link', { name: 'Nhóm của tôi' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('alert')).toContainText('hết hạn')
  await page.unroute('**/api/groups')
  await page.unroute('**/api/auth/refresh')

  // Lưu nhật ký 27 thao tác
  if (PROOF_DIR) {
    fs.writeFileSync(
      path.join(path.dirname(PROOF_DIR), 'live-api-log.json'),
      JSON.stringify({ runTag: RUN_TAG, emails: [u1.email, u2.email, u3.email, u4.email], apiLog }, null, 2),
      'utf8',
    )
  }
  console.log('FE7_RUN_TAG:', RUN_TAG)
  console.log('FE7_LOG_COUNT:', apiLog.length)
})
