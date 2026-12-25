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
    await expect(p).toHaveURL(/login$/)
    await login()
    await expect(p).toHaveURL(url)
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
  await expect(p.getByText(tenNhom)).toBeVisible()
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
  await expect(p.getByText(tenNhom)).toHaveCount(2)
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
    await expect(p.getByText(title, { exact: true })).toBeVisible()
    expect(posts).toBe(1)
    expect(reads).toBe(group ? 3 : 2)
    await p.unroute(endpoint)
    await reload()
    await expect(p.getByText(title, { exact: true })).toHaveCount(1)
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
  await p.getByLabel('Tháng sự kiện').fill('2028-01')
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
