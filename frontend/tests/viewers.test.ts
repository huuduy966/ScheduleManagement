import { expect, test } from 'vitest'
import { createMock } from '../src/mocks/eventService'
import { fixtures } from '../src/mocks/fixtures'
import { toCreateRequest, toViewerRequest } from '../src/features/events/eventMapper'
import { visibleRange } from '../src/features/calendar/calendarDates'
const date = new Date(2026, 11, 16)
const range = visibleRange('Tuần', date)
test('F4.12 M2 quyền khi đóng, mở và gỡ 102', async () => {
  const db = createMock(fixtures(date))
  for (const shared of [false, true]) {
    if (shared) db.shared.add(10)
    else db.shared.delete(10)
    for (const user of [101, 102, 103, 104]) {
      const group = db.groups(user)
      const rows = await group.list(range)
      const visible = (id: number) => rows.some((row) => row.maSuKien === id)
      const own = (await db.personal(user).list(range)).some((row) => row.maSuKien === 6)
      console.log({ shared, user, M1: own, GioiHan: visible(7), CongKhai: visible(4) })
      expect(own).toBe(user === 101)
      expect(visible(7)).toBe(user === 101 || user === 102)
      expect(visible(4)).toBe(user === 101 || (user !== 104 && shared))
      if (user !== 101) {
        expect(rows.filter((e) => e.maNhom === 10).every((e) => !e.danhSachNguoiXem)).toBe(true)
        await expect(group.remove(7)).rejects.toMatchObject({ status: 403 })
        await expect(
          db.setViewers(user, 7, { cheDoXem: 'GioiHan', danhSachMaND: [103] }),
        ).rejects.toMatchObject({ status: 403 })
      }
    }
  }
  const request = toViewerRequest({ tieuDe: 'Họp', cheDoXem: 'GioiHan', danhSachNguoiXem: [103] })
  expect(request).toEqual({ cheDoXem: 'GioiHan', danhSachMaND: [103] })
  await db.setViewers(101, 7, request)
  await expect(db.groups(102).get(7)).rejects.toMatchObject({ status: 403 })
  expect((await db.groups(103).get(7)).maSuKien).toBe(7)
  await expect(db.personal(101).list({ ...range, ...{ maNhom: 10 } })).rejects.toMatchObject({
    status: 403,
  })
})
test('F4.12 đúng tên trường, quyền người tạo, danh sách duy nhất', async () => {
  const db = createMock([])
  const draft = {
    tieuDe: 'Họp',
    maNhom: 10,
    ngayBatDau: '2026-12-16',
    ngayKetThuc: '2026-12-16',
    cheDoXem: 'GioiHan' as const,
  }
  for (const ids of [[], [102, 102]])
    expect(() => toCreateRequest({ ...draft, danhSachNguoiXem: ids })).toThrow()
  const body = toCreateRequest({ ...draft, danhSachNguoiXem: [102] })
  expect(body).toEqual({ ...draft, danhSachNguoiXem: [102] })
  await expect(db.groups(104).create(body)).rejects.toMatchObject({ status: 403 })
  await expect(db.groups(101).create({ ...body, danhSachNguoiXem: [104] })).rejects.toMatchObject({
    status: 403,
  })
  const row = await db.groups(101).create(body)
  expect((await db.groups(102).get(row.maSuKien)).tieuDe).toBe('Họp')
  expect(db.history.every((e) => e.url === 'mock:nhom')).toBe(true)
  console.log(body, toViewerRequest(body))
})
