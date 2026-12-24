import { expect, test } from 'vitest'
import { createMock } from '../src/mocks/eventService'
const range = { from: '2027-01-01T20:00:00Z', to: '2027-01-01T21:00:00Z' }
const dates = { ngayBatDau: '2026-12-31', ngayKetThuc: '2027-01-01' }
test('F4.7/8/9 POST GET PUT DELETE, giữ múi giờ, xoá mô tả, đổi kiểu', async () => {
  const db = createMock([]),
    s = db.personal(101)
  expect(await s.list(range)).toEqual([])
  const created = await s.create({ ...dates, tieuDe: 'M3', muiGio: 'America/New_York', moTa: 'Cũ' })
  const id = created.maSuKien
  expect(await s.list(range)).toEqual([created])
  await s.update(id, { ...dates, tieuDe: 'Nghỉ năm mới' })
  expect(await s.get(id)).toMatchObject({ moTa: 'Cũ', muiGio: 'America/New_York' })
  expect((await s.list(range)).map((e) => e.maSuKien)).toEqual([id])
  expect(await s.list({ from: '2027-01-02T05:00:00Z', to: '2027-01-02T06:00:00Z' })).toEqual([])
  expect(
    await s.update(id, { tieuDe: 'Giờ', moTa: null, gioBatDau: range.from, gioKetThuc: range.to }),
  ).toMatchObject({ moTa: null, ngayBatDau: null, ngayKetThuc: null })
  expect(await s.update(id, { ...dates, tieuDe: 'Ngày' })).toMatchObject({
    gioBatDau: null,
    gioKetThuc: null,
  })
  await expect(db.personal(102).get(id)).rejects.toMatchObject({ status: 403 })
  expect(await s.remove(id)).toBeUndefined()
  await expect(s.get(id)).rejects.toMatchObject({ status: 404 })
  expect(db.history.map((r) => r.status)).toEqual([
    200, 201, 200, 200, 200, 200, 200, 200, 200, 403, 204, 404,
  ])
  console.log(JSON.stringify(db.history))
})
test('F4.8/9/10 kiểm query, ID và body tại service', async () => {
  const db = createMock([]),
    s = db.personal(101)
  await s.list({ from: '2026-12-14T00:00:00+07:00', to: '2026-12-21T00:00:00+07:00' })
  console.log('F4.8', db.history[0].url)
  const url = new URL(db.history[0].url, 'http://localhost')
  expect(url.pathname).toBe('/api/events')
  expect([...url.searchParams.keys()]).toEqual(['from', 'to'])
  expect(db.history[0].url).toContain('/api/events?from=2026-12-14T00%3A00%3A00%2B07%3A00&to=')
  await expect(s.list({ ...range, from: range.to })).rejects.toMatchObject({ status: 422 })
  await expect(s.list({ ...range, from: '' })).rejects.toMatchObject({ status: 400 })
  await expect(s.get(0)).rejects.toMatchObject({ status: 400 })
  await expect(s.create({ ...dates, tieuDe: 'Nhóm', maNhom: 10 })).rejects.toMatchObject({
    status: 403,
  })
  const event = await s.create({ ...dates, tieuDe: 'Tên' })
  expect(event.muiGio).toBe('Asia/Ho_Chi_Minh')
  for (const extra of [{ maNhom: null }, { maSuKien: 4 }, { ngayKetThuc: null }, { mau: 'đỏ' }]) {
    await expect(
      s.update(event.maSuKien, { ...dates, tieuDe: 'Tên', ...extra }),
    ).rejects.toMatchObject({ status: 400, maLoi: 'DU_LIEU_KHONG_HOP_LE' })
  }
  await expect(s.update(event.maSuKien, { tieuDe: 'Tên' })).rejects.toMatchObject({ status: 400 })
})
test('F4.8 ID giao biên qua đúng hàm list của ứng dụng', async () => {
  const db = createMock([]),
    service = db.personal(101)
  const range = { from: '2026-12-14T00:00:00+07:00', to: '2026-12-21T00:00:00+07:00' }
  const at = (day: number) => '2026-12-' + day + 'T00:00:00+07:00'
  for (const [index, [a, b]] of [
    [12, 14],
    [21, 22],
    [13, 15],
    [20, 22],
    [13, 22],
  ].entries()) {
    await service.create({ tieuDe: 'ABCDE'[index], gioBatDau: at(a), gioKetThuc: at(b) })
  }
  const rows = await service.list(range)
  const actual = rows.map((e) => [e.maSuKien, e.tieuDe])
  const expected = [
    [3, 'C'],
    [4, 'D'],
    [5, 'E'],
  ]
  expect(actual).toEqual(expected)
  console.log('F4.8', JSON.stringify({ url: db.history.at(-1)!.url, expected, actual }))
})
