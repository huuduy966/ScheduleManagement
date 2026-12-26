import { test, expect, type Page, type APIRequestContext } from '@playwright/test'
import { shot } from '../proof'
import type { EventDto } from '../../src/types/event'

const api = process.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api'
const password = 'AstralTest123'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })

async function setup(p: Page, request: APIRequestContext) {
  const email = 'fe7_stable_' + Date.now() + '@example.com'
  const data = { email, matKhau: password }
  expect(
    (
      await request.post(api + '/auth/register', { data: { ...data, hoTen: 'Thử tích hợp' } })
    ).status(),
  ).toBe(201)
  const response = await request.post(api + '/auth/login', { data })
  expect(response.status()).toBe(200)
  const headers = { Authorization: 'Bearer ' + (await response.json()).accessToken }
  async function login() {
    await p.getByLabel('Email').fill(email)
    await p.getByLabel('Mật khẩu').fill(password)
    await button(p, 'Đăng nhập').click()
    await expect(p).not.toHaveURL(/login$/)
  }
  async function reload() {
    const url = p.url()
    await p.reload()
    await expect(p).toHaveURL(url)
    await expect(p.getByRole('heading', { name: 'Đăng nhập' })).toHaveCount(0)
  }
  async function create(data: object) {
    const r = await request.post(api + '/events', { headers, data })
    expect(r.status()).toBe(201)
    return (await r.json()) as EventDto
  }
  await p.clock.setFixedTime(new Date('2026-12-16T13:25:00+07:00'))
  return { headers, login, reload, create }
}

test('F7.2 đăng xuất khi refresh đang chờ không khôi phục phiên cũ', async ({
  page: p,
  request,
}) => {
  const { login } = await setup(p, request)
  await p.goto('/profile')
  await login()
  let resume!: () => void
  const wait = new Promise<void>((resolve) => {
    resume = resolve
  })
  let ready = false,
    reads = 0
  await p.route(api + '/notes', async (r) => {
    reads++
    await r.fulfill({ status: 401, json: { maLoi: 'CHUA_XAC_THUC' } })
  })
  await p.route(api + '/auth/refresh', async (r) => {
    const response = await r.fetch()
    expect(response.status()).toBe(200)
    ready = true
    await wait
    await r.fulfill({ response })
  })
  await p.getByRole('link', { name: 'Ghi chú' }).click()
  await expect.poll(() => ready).toBe(true)
  await p.getByRole('link', { name: 'Hồ sơ' }).click()
  await button(p, 'Đăng xuất').click()
  await expect(p).toHaveURL(/login$/)
  const done = p.waitForResponse(api + '/auth/refresh')
  resume()
  await (await done).finished()
  await p.goBack()
  await expect(p.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible()
  expect(reads).toBe(1)
})

test('F7.4 mất phản hồi POST khi đã có nhóm trùng tên', async ({ page: p, request }) => {
  const { login, headers } = await setup(p, request)
  const endpoint = api + '/groups'
  const tenNhom = 'Cùng tên'
  expect(
    (await request.post(endpoint, { headers, data: { tenNhom, moLichChung: false } })).status(),
  ).toBe(201)
  await p.goto('/groups')
  await login()
  await expect(p.getByRole('main').getByText(tenNhom)).toBeVisible()
  let writes = 0
  await p.route(endpoint, async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    writes++
    const response = await route.fetch()
    expect(response.status()).toBe(201)
    await route.abort('failed')
  })
  await button(p, 'Tạo nhóm').click()
  await p.getByLabel('Tên nhóm').fill(tenNhom)
  await button(p, 'Lưu nhóm').click()
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(p.getByRole('main').getByText(tenNhom)).toHaveCount(2)
  expect(writes).toBe(1)
})

test('F7.4 nhóm và ghi chú chỉ POST một lần dù mất phản hồi hoặc GET lại lỗi', async ({
  page: p,
  request,
}) => {
  const { headers, login, reload } = await setup(p, request)
  await p.goto('/groups')
  await login()
  await expect(button(p, 'Tạo nhóm')).toBeVisible()
  for (const path of ['groups', 'notes']) {
    const endpoint = api + '/' + path
    const group = path === 'groups'
    if (!group) await p.getByRole('link', { name: 'Ghi chú' }).click()
    const title = group ? 'Nhóm không lặp' : 'Ghi chú không lặp'
    await button(p, group ? 'Tạo nhóm' : 'Viết ghi chú').click()
    await p.getByLabel(group ? 'Tên nhóm' : 'Nội dung', { exact: true }).fill(title)
    let posts = 0,
      reads = 0
    await p.route(endpoint, async (route) => {
      if (route.request().method() === 'POST') {
        posts++
        const r = await route.fetch()
        expect(r.status()).toBe(201)
        if (group) return route.fulfill({ response: r })
        return route.abort('failed')
      }
      if (posts && ++reads <= (group ? 2 : 1)) return route.abort('failed')
      return route.continue()
    })
    await button(p, group ? 'Lưu nhóm' : 'Lưu ghi chú').click()
    await expect(p.getByRole('alert')).toContainText('Chưa xác định')
    await button(p, 'Kiểm tra lại').click()
    await expect(p.getByRole('dialog')).toHaveCount(0)
    await expect(p.getByRole('main').getByText(title, { exact: true })).toBeVisible()
    expect(posts).toBe(1)
    expect(reads).toBe(group ? 3 : 2)
    await p.unroute(endpoint)
    await reload()
    await expect(p.getByRole('main').getByText(title, { exact: true })).toHaveCount(1)
    const result = await request.get(endpoint, { headers })
    expect(await result.json()).toHaveLength(1)
    console.log(path, { posts, reads, afterReload: 1 })
  }
  const note = p.locator('article').filter({ hasText: 'Ghi chú không lặp' })
  await note.getByRole('button', { name: 'Chỉnh sửa' }).click()
  await p.getByLabel('Nội dung').fill('Đã sửa bền vững')
  await button(p, 'Lưu ghi chú').click()
  await expect(p.getByText('Đã sửa bền vững')).toBeVisible()
  await reload()
  await expect(p.getByText('Đã sửa bền vững')).toBeVisible()
  await button(p, 'Xóa').click()
  await button(p, 'Xác nhận xóa').click()
  await expect(p.getByText(/Chưa có ghi chú/)).toBeVisible()
  await reload()
  await expect(p.getByText(/Chưa có ghi chú/)).toBeVisible()
})

test('F7.3 tìm ghi chú ngoài 180 ngày và không tải lại danh sách sau khi sửa', async ({
  page: p,
  request,
}) => {
  const { headers, login, create } = await setup(p, request)
  const team = await request.post(api + '/groups', {
    headers,
    data: { tenNhom: 'Lịch xa', moLichChung: true },
  })
  expect(team.status()).toBe(201)
  const { maNhom } = await team.json()
  for (const title of ['Cá nhân xa', 'Sự kiện nhóm xa']) {
    const data = title === 'Cá nhân xa' ? {} : { maNhom, cheDoXem: 'CongKhai' }
    const event = await create({
      ...data,
      tieuDe: title,
      ngayBatDau: '2028-01-05',
      ngayKetThuc: '2028-01-05',
    })
    const r = await request.post(api + '/notes', {
      headers,
      data: { maSuKien: event.maSuKien, noiDung: 'Nội dung ' + event.maSuKien },
    })
    expect(r.status()).toBe(201)
  }
  await p.goto('/notes')
  await login()
  const find = p.getByLabel('Tìm ghi chú')
  await find.fill('Cá nhân xa')
  await expect(p.locator('article')).toHaveCount(1)
  await find.fill('Sự kiện nhóm xa')
  await p.getByRole('textbox', { name: 'Tháng sự kiện', exact: true }).fill('2028-01')
  await expect(p.locator('article')).toContainText('Sự kiện nhóm xa')
  let reads = 0
  p.on('request', (r) => {
    if (r.method() === 'GET' && r.url().startsWith(api + '/')) reads++
  })
  await button(p, 'Chỉnh sửa').click()
  await p.getByLabel('Nội dung').fill('Ghi chú đã cập nhật')
  await button(p, 'Lưu ghi chú').click()
  await expect(p.locator('article')).toContainText('Ghi chú đã cập nhật')
  expect(reads).toBe(0)
  await shot(p, 'F7.3-notes')
})

test('F7.3 M1 M3 F4.9 tải lại sau tạo, đổi hai kiểu, xóa mô tả và xóa sự kiện', async ({
  page: p,
  request,
}) => {
  const { headers, login, reload, create } = await setup(p, request)
  const timed = { gioBatDau: '2026-12-16T08:00:00+07:00', gioKetThuc: '2026-12-16T10:00:00+07:00' }
  const days = { ngayBatDau: '2026-12-16', ngayKetThuc: '2026-12-17' }
  const event = await create({
    ...timed,
    tieuDe: 'M1',
    moTa: 'Ghi nhớ',
    muiGio: 'America/New_York',
  })
  const url = api + '/events/' + event.maSuKien
  const card = p.locator('[data-id="' + event.maSuKien + '"]')
  await p.goto('/')
  await login()
  async function verify(title: string) {
    await reload()
    await expect(card.first()).toContainText(title)
    const r = await request.get(url, { headers })
    expect(r.status()).toBe(200)
    const row = await r.json()
    expect(row.tieuDe).toBe(title)
    console.log('GET sau tải lại', title, row.maSuKien, row.muiGio)
    return row
  }
  expect((await verify('M1')).moTa).toBe('Ghi nhớ')
  async function update(tieuDe: string, data: object) {
    expect((await request.put(url, { headers, data: { ...data, tieuDe } })).status()).toBe(200)
    return verify(tieuDe)
  }
  expect(await update('Đổi tên', timed)).toMatchObject({
    muiGio: 'America/New_York',
    moTa: 'Ghi nhớ',
  })
  expect(await update('Cả ngày', { ...days, moTa: null })).toMatchObject({
    ...days,
    gioBatDau: null,
    gioKetThuc: null,
    moTa: null,
  })
  expect(await update('Theo giờ', timed)).toMatchObject({ ngayBatDau: null, ngayKetThuc: null })
  for (const bad of [{}, { ...timed, maNhom: null }, { ...timed, extra: true }]) {
    expect((await request.put(url, { headers, data: { tieuDe: 'Sai', ...bad } })).status()).toBe(
      400,
    )
  }
  expect((await request.delete(url, { headers })).status()).toBe(204)
  await reload()
  await expect(p.getByText(/Chưa có sự kiện trong kỳ/)).toBeVisible()
  await expect(card).toHaveCount(0)
  expect((await request.get(url, { headers })).status()).toBe(404)
})

test('F7.3 F4.8 biên tuần A–E, ngày, tháng và kỳ trống', async ({ page: p, request }) => {
  const { headers, create } = await setup(p, request)
  const time = (dd: number) => '2026-12-' + dd + 'T00:00:00+07:00'
  for (const [i, [a, b]] of [
    [13, 14],
    [21, 22],
    [13, 15],
    [20, 22],
    [13, 22],
  ].entries()) {
    await create({ tieuDe: 'ABCDE'[i], gioBatDau: time(a), gioKetThuc: time(b) })
  }
  async function range(from: string, to: string, want: string) {
    const params = new URLSearchParams({ from, to })
    const r = await request.get(api + '/events?' + params, { headers })
    expect(r.status()).toBe(200)
    const rows: EventDto[] = await r.json()
    expect(
      rows
        .map((e) => e.tieuDe)
        .sort()
        .join(''),
    ).toBe(want)
    console.log(
      params.toString(),
      want,
      rows.map((e) => e.maSuKien),
    )
  }
  await range(time(14), time(21), 'CDE')
  await range(time(16), time(17), 'E')
  await range('2026-11-30T00:00:00+07:00', '2027-01-11T00:00:00+07:00', 'ABCDE')
  await range(time(22), time(29), '')
})

test('F7.3 M4 lịch dày trên PostgreSQL, mở đúng bản ghi sau tải lại', async ({
  page: p,
  request,
}) => {
  const { login, create, reload } = await setup(p, request)
  const rows = []
  for (const count of [2, 3, 5]) {
    for (let i = 0; i < count; i++) {
      const date = '2026-12-' + (14 + count)
      rows.push(
        await create({
          tieuDe: 'M4 · Chuẩn bị bản trình bày kiến trúc dịch vụ ' + count + '-' + i,
          gioBatDau: date + 'T10:00:00+07:00',
          gioKetThuc: date + 'T11:00:00+07:00',
        }),
      )
    }
  }
  await p.setViewportSize({ width: 1366, height: 768 })
  await p.goto('/')
  await login()
  await reload()
  const grid = p.getByRole('region', { name: 'Lưới lịch' })
  const dense = grid.getByRole('button', { name: /5 sự kiện/ })
  await expect(dense).toBeVisible()
  await shot(p, 'F7.3-M4')
  await dense.click()
  const dialog = p.getByRole('dialog')
  await expect(dialog.locator('[data-id]')).toHaveCount(5)
  await dialog.locator('[data-id="' + rows[9].maSuKien + '"]').click()
  await expect(dialog).toHaveAccessibleName(rows[9].tieuDe)
  await shot(p, 'F7.3-M4-detail')
})

test('Điều hướng nhóm không sửa nhầm, tự loại nhóm vừa mất quyền hoặc bị xóa', async ({
  page: p,
  request,
}) => {
  const { headers, login } = await setup(p, request)
  const endpoint = api + '/groups'
  const make = await request.post(endpoint, {
    headers,
    data: { tenNhom: 'Nhóm ban đầu', moLichChung: false },
  })
  expect(make.status()).toBe(201)
  const { maNhom } = await make.json()
  await p.goto('/groups/' + maNhom)
  await login()
  await button(p, 'Tạo nhóm').click()
  await p.getByLabel('Tên nhóm').fill('Nhóm mới')
  const [saved] = await Promise.all([
    p.waitForResponse((r) => r.url() === endpoint && r.request().method() === 'POST'),
    button(p, 'Lưu nhóm').click(),
  ])
  expect(saved.status()).toBe(201)
  const sidebar = p.getByRole('group', { name: 'Danh sách nhóm' })
  await expect(sidebar.getByRole('link', { name: 'Nhóm mới' })).toBeVisible()
  await expect(p.getByRole('heading', { level: 1 })).toHaveText('Nhóm ban đầu')
  const groups = await (await request.get(endpoint, { headers })).json()
  expect(groups.map((g: { tenNhom: string }) => g.tenNhom).sort()).toEqual([
    'Nhóm ban đầu',
    'Nhóm mới',
  ])
  const deleted = await request.delete(endpoint + '/' + maNhom, { headers })
  expect(deleted.ok()).toBeTruthy()
  await p.getByLabel('Mở lịch chung', { exact: true }).click()
  await expect(p.getByRole('alert')).toContainText('không còn quyền')
  await expect(sidebar.getByRole('link', { name: 'Nhóm ban đầu' })).toHaveCount(0)
  await expect(button(p, 'Đổi tên')).toHaveCount(0)
  await expect(p.getByLabel('Mã người dùng')).toHaveCount(0)
})

test('Chỉ dùng tháng mới nhất và lọc ghi chú tại chỗ không gửi thêm yêu cầu', async ({
  page: p,
  request,
}) => {
  const { login, headers, create } = await setup(p, request)
  const res = await request.post(api + '/groups', {
    headers,
    data: { tenNhom: 'Nhóm kiểm thử', moLichChung: true },
  })
  const { maNhom } = await res.json()
  for (const month of ['01', '02']) {
    const day = '2028-' + month + '-10'
    const event = await create({
      maNhom,
      tieuDe: 'Lịch học ' + month,
      ngayBatDau: day,
      ngayKetThuc: day,
      cheDoXem: 'CongKhai',
    })
    const note = await request.post(api + '/notes', {
      headers,
      data: { maSuKien: event.maSuKien, noiDung: 'Bài tập ' + month },
    })
    expect(note.status()).toBe(201)
  }
  await p.goto('/notes')
  await login()
  const month = p.getByRole('textbox', { name: 'Tháng sự kiện', exact: true })
  await expect(button(p, 'Viết ghi chú')).toBeEnabled()
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const jan = (url: URL) =>
    url.pathname === '/api/events' && !!url.searchParams.get('from')?.startsWith('2028-01')
  await p.route(jan, async (r) => {
    const response = await r.fetch()
    await gate
    await r.fulfill({ response })
  })
  const pending = p.waitForRequest((request) => jan(new URL(request.url())))
  await month.fill('01/2028')
  await pending
  await month.fill('02/2028')
  await expect(p.getByRole('article')).toContainText('Bài tập 02')
  const delivered = p.waitForResponse((response) => jan(new URL(response.url())))
  release()
  await delivered
  let reads = 0
  p.on('request', (r) => {
    if (r.url().startsWith(api + '/')) reads++
  })
  await button(p, 'Cá nhân').click()
  await expect(p.getByRole('article')).toHaveCount(0)
  await p.getByRole('searchbox').fill('LỊCH HỌC')
  await button(p, 'Nhóm').click()
  await expect(p.getByRole('article')).toHaveCount(1)
  await expect(p.getByRole('article')).toContainText('Bài tập 02')
  expect(reads).toBe(0)
})

test('Đồng bộ thủ công đúng nhóm một lần qua resize, tải lại và đổi trang', async ({
  page: p,
  request,
}) => {
  const { login, headers } = await setup(p, request)
  const tenNhom = 'Nhóm thử ' + 'lịch chung '.repeat(5).trim()
  const group = await request.post(api + '/groups', {
    headers,
    data: { tenNhom, moLichChung: true },
  })
  expect(group.status()).toBe(201)
  const { maNhom } = await group.json()
  const calls: unknown[] = []
  let resume!: () => void
  const hold = new Promise<void>((resolve) => {
    resume = resolve
  })
  await p.route(api + '/sync/google', async (route) => {
    calls.push(route.request().postDataJSON())
    await hold
    await route.fulfill({
      json: {
        trangThai: 'HoanTat',
        soSuKienDayLen: 3,
        soSuKienKeoVe: 2,
        soLoi: 0,
        soChoDoiSoat: 0,
        thoiDiemDongBo: new Date().toISOString(),
      },
    })
  })
  await p.goto('/sync')
  await login()
  await expect(button(p, 'Google · Chưa liên kết')).toBeVisible()
  const events = (url: URL) =>
    url.pathname.endsWith('/events') && url.searchParams.get('maNhom') === String(maNhom)
  await p.route(events, (r) => r.fulfill({ status: 503, json: { title: 'Lỗi tải' } }), { times: 1 })
  await button(p, tenNhom).click()
  await button(p, 'Tải lại sự kiện').click()
  await expect(p.getByText('Lịch này chưa có sự kiện.')).toBeVisible()
  expect(calls).toEqual([])
  await button(p, 'Đồng bộ ngay').click()
  await expect.poll(() => calls.length).toBe(1)
  await expect(button(p, 'Cá nhân')).toBeDisabled()
  for (const width of [1121, 1120, 768, 767, 720, 719, 701, 700, 390, 360, 1280]) {
    await p.setViewportSize({ width, height: 800 })
    await expect(button(p, 'Đang đồng bộ…')).toBeDisabled()
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  resume()
  await expect(p.getByText('Đẩy lên 3 · Kéo về 2')).toBeVisible()
  await button(p, 'Cá nhân').click()
  await expect(p.getByText('Chưa có lần đồng bộ nào.')).toBeVisible()
  await button(p, tenNhom).click()
  await expect(p.getByText('Đẩy lên 3 · Kéo về 2')).toBeVisible()
  await p.getByRole('link', { name: 'Hồ sơ' }).click()
  await expect(button(p, 'Lưu hồ sơ')).toBeVisible()
  await p.getByRole('link', { name: 'Đồng bộ' }).click()
  await expect(button(p, 'Đồng bộ ngay')).toBeVisible()
  expect(calls).toEqual([{ huongDongBo: 'HaiChieu', maNhom }])
})

test('Hồ sơ nhận hủy và cấp quyền qua tab phụ, không tự đồng bộ', async ({ page: p, request }) => {
  const { login, headers } = await setup(p, request)
  await p.goto('/profile')
  await login()
  const redirect = p.url()
  const me = await (await request.get(api + '/users/me', { headers })).json()
  const linked = { ...me, daLienKetGoogle: true, emailGoogle: me.email }
  let posts = 0
  let state = 'cancel'
  let syncs = 0
  await p.route(api + '/sync/google', (r) => {
    syncs++
    return r.abort()
  })
  await p.route(api + '/users/me', (r) => r.fulfill({ json: posts ? linked : me }))
  await p
    .context()
    .route('**/consent-test**', (r) => r.fulfill({ contentType: 'text/html', body: 'Consent' }))
  await p.route(api + '/auth/google/link', (r) => {
    if (r.request().method() === 'GET') {
      const params = new URLSearchParams({ state, redirect_uri: redirect })
      return r.fulfill({ json: { state, url: new URL('/consent-test?' + params, redirect).href } })
    }
    expect(r.request().postDataJSON()).toEqual({
      authorizationCode: 'sample',
      redirectUri: redirect,
      state: 'accept',
    })
    posts++
    return r.fulfill({ json: linked })
  })
  for (const result of ['error=access_denied', 'code=sample']) {
    const popup = p.context().waitForEvent('page')
    await button(p, 'Liên kết Google').click()
    const tab = await popup
    await tab.waitForURL('**/consent-test**')
    await tab.goto(redirect + '?state=' + state + '&' + result, { waitUntil: 'commit' })
    await expect.poll(() => tab.isClosed()).toBe(true)
    if (state === 'cancel') {
      await expect(p.getByRole('alert')).toContainText('từ chối')
      expect(posts).toBe(0)
      state = 'accept'
    } else await expect(button(p, 'Hủy liên kết')).toBeVisible()
  }
  await p.getByRole('link', { name: 'Đồng bộ' }).click()
  await expect(button(p, 'Google · Đã liên kết')).toBeVisible()
  expect(posts).toBe(1)
  expect(syncs).toBe(0)
})

test('Chờ cập nhật chia sẻ xong trước khi đổi tên nhóm', async ({ page: p, request }) => {
  const { login, headers } = await setup(p, request)
  const group = await request.post(api + '/groups', {
    headers,
    data: { tenNhom: 'Nhóm thử chia sẻ', moLichChung: false },
  })
  expect(group.status()).toBe(201)
  const { maNhom } = await group.json()
  await p.goto('/groups/' + maNhom)
  await login()
  const sharing = p.getByLabel('Mở lịch chung')
  await expect(sharing).toBeVisible()
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  await p.route(
    api + '/groups',
    async (route) => {
      await pending
      await route.continue()
    },
    { times: 1 },
  )
  const saved = p.waitForResponse(api + '/groups/' + maNhom + '/sharing')
  await sharing.check()
  expect((await saved).status()).toBe(200)
  try {
    await expect(button(p, 'Đổi tên')).toBeDisabled({ timeout: 2000 })
  } finally {
    release()
  }
  await expect(button(p, 'Đổi tên')).toBeEnabled()
  await expect(sharing).toBeChecked()
})

for (const path of ['/profile', '/sync']) {
  test('Callback backend tự đóng và kiểm tra hồ sơ tại ' + path, async ({ page: p, request }) => {
    const { login, headers } = await setup(p, request)
    await p.goto(path)
    await login()
    const origin = new URL(p.url()).origin
    const me = await (await request.get(api + '/users/me', { headers })).json()
    let reads = 0,
      writes = 0,
      linked = false
    const action = button(p, 'Liên kết Google')
    await p.route(api + '/users/me', (r) => {
      reads++
      return r.fulfill({
        json: { ...me, daLienKetGoogle: linked, emailGoogle: linked ? me.email : null },
      })
    })
    await p.route(api + '/sync/google', (r) => {
      writes++
      return r.abort()
    })
    let state = ''
    await p.route(api + '/auth/google/link', (r) => {
      if (r.request().method() !== 'GET') {
        writes++
        return r.abort()
      }
      const params = new URLSearchParams({ state, redirect_uri: api + '/auth/google/callback' })
      return r.fulfill({ json: { state, url: origin + '/consent-test?' + params } })
    })
    await p
      .context()
      .route('**/consent-test**', (r) => r.fulfill({ body: 'Consent', contentType: 'text/html' }))
    // Trình duyệt chặn popup ở lần đầu. Liên kết dự phòng vẫn phải mở đúng lượt.
    await p.evaluate(() => {
      const open = window.open
      window.open = () => {
        window.open = open
        return null
      }
    })
    for (const result of ['denied', 'failed', 'unconfirmed', 'linked']) {
      state = result + '-test'
      const popup = p.context().waitForEvent('page')
      await action.click()
      if (result === 'denied') await p.getByRole('link', { name: 'Mở Google để liên kết' }).click()
      const tab = await popup
      await tab.waitForURL('**/consent-test**')
      linked = result === 'linked'
      const status = result === 'unconfirmed' ? 'linked' : result
      await tab.goto(origin + '/oauth/google/complete#result=' + status + '&state=' + state, {
        waitUntil: 'commit',
      })
      await expect.poll(() => tab.isClosed(), { timeout: 5000 }).toBe(true)
      await expect(p).toHaveURL(path)
      if (linked) {
        await expect(button(p, 'Hủy liên kết')).toBeVisible()
        await expect(p.getByText('Liên kết Google thành công.')).toBeVisible()
      } else {
        await expect(p.getByRole('alert')).toContainText(
          result === 'denied' ? 'từ chối' : result === 'failed' ? 'Không thể' : 'Chưa thấy',
        )
      }
    }
    expect(reads).toBe(2)
    expect(writes).toBe(0)
  })
}

test('F5 giữ phiên trên /notes, xoay refreshToken và đăng xuất xóa sạch sessionStorage', async ({
  page: p,
  request,
}) => {
  const { login, headers } = await setup(p, request)
  const note = await request.post(api + '/notes', {
    headers,
    data: { noiDung: 'Ghi chú giữ phiên F5' },
  })
  expect(note.status()).toBe(201)
  await p.goto('/notes')
  await login()
  await expect(p.getByText('Ghi chú giữ phiên F5')).toBeVisible()
  const firstToken = await p.evaluate(() => sessionStorage.getItem('astral.refreshToken'))
  expect(firstToken).toBeTruthy()
  let refreshes = 0
  p.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/auth/refresh')) refreshes++
  })
  await p.reload()
  await expect(p).toHaveURL(/\/notes$/)
  await expect(p.getByText('Ghi chú giữ phiên F5')).toBeVisible()
  expect(refreshes).toBe(1)
  const rotatedToken = await p.evaluate(() => sessionStorage.getItem('astral.refreshToken'))
  expect(rotatedToken).toBeTruthy()
  expect(rotatedToken).not.toBe(firstToken)
  await p.getByRole('link', { name: 'Hồ sơ' }).click()
  await button(p, 'Đăng xuất').click()
  await expect(p).toHaveURL(/\/login$/)
  expect(await p.evaluate(() => sessionStorage.getItem('astral.refreshToken'))).toBeNull()
  await p.goto('/notes')
  await expect(p).toHaveURL(/\/login$/)
})

test('refreshToken không hợp lệ trong sessionStorage sẽ xóa và về /login khi F5', async ({
  page: p,
}) => {
  await p.goto('/login')
  await p.evaluate(() => sessionStorage.setItem('astral.refreshToken', 'invalid-revoked-token'))
  await p.goto('/notes')
  await expect(p).toHaveURL(/\/login$/)
  expect(await p.evaluate(() => sessionStorage.getItem('astral.refreshToken'))).toBeNull()
})

test('Callback OAuth không gọi /auth/refresh dù sessionStorage đang có refreshToken', async ({
  page: p,
  request,
}) => {
  const { login } = await setup(p, request)
  await p.goto('/profile')
  await login()
  const saved = await p.evaluate(() => sessionStorage.getItem('astral.refreshToken'))
  expect(saved).toBeTruthy()
  let refreshes = 0
  p.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/auth/refresh')) refreshes++
  })
  for (const target of [
    '/oauth/google/complete#result=linked&state=keep-session',
    '/sync?code=sample&state=keep-session',
  ]) {
    await p.goto(target)
    await expect(p.getByRole('status')).toContainText('Quay lại tab Astral')
  }
  expect(refreshes).toBe(0)
  expect(await p.evaluate(() => sessionStorage.getItem('astral.refreshToken'))).toBe(saved)
})
