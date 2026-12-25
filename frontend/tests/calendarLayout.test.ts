import { expect, test } from 'vitest'
import { addMonths } from 'date-fns'
import type { EventDto } from '../src/types/event'
import { layoutDay, project, onDay } from '../src/features/calendar/calendarLayout'
const day = new Date(2026, 11, 16)
const base: EventDto = {
  maSuKien: 1,
  maNguoiTao: 101,
  tieuDe: 'Lịch',
  cheDoXem: 'RiengTu',
  trangThaiDongBo: 'NoiBo',
  ngayTao: '2026-12-16T00:00:00Z',
  ngaySua: '2026-12-16T00:00:00Z',
}
function item(id: number, start: string, end: string) {
  return project({
    ...base,
    maSuKien: id,
    gioBatDau: '2026-12-16T' + start + ':00+07:00',
    gioKetThuc: '2026-12-16T' + end + ':00+07:00',
  })
}
test('F4.1 tiếp giáp dùng lại làn', () => {
  const result = layoutDay(
    [item(2, '10:00', '11:00'), item(1, '08:00', '10:00'), item(3, '11:00', '12:00')],
    day,
  )
  expect(result.map((s) => [s.start, s.end, s.lane, s.lanes])).toEqual([
    [480, 600, 0, 1],
    [600, 660, 0, 1],
    [660, 720, 0, 1],
  ])
})
test('F4.2 cụm gián tiếp, ưu tiên dài rồi ID, thu hồi làn', () => {
  const result = layoutDay(
    [
      item(1, '09:00', '10:00'),
      item(3, '09:45', '11:00'),
      item(4, '10:00', '10:45'),
      item(5, '12:00', '12:15'),
    ],
    day,
  )
  expect(result.map((s) => [s.lane, s.lanes])).toEqual([
    [0, 2],
    [1, 2],
    [0, 2],
    [0, 1],
  ])
  for (const n of [2, 3, 5]) {
    const dense = layoutDay(
      Array.from({ length: n }, (_, i) => item(n - i, '14:00', i === 0 ? '16:00' : '15:00')),
      day,
    )
    expect(dense[0].event.maSuKien).toBe(n)
    expect(dense[1].event.maSuKien).toBe(1)
    expect(dense.every((s, i) => s.lanes === n && s.lane === i)).toBe(true)
  }
})
test('F4.3 ngày cuối, ngày nhuận, tháng ngắn', () => {
  const m3 = project({
    ...base,
    ngayBatDau: '2026-12-31',
    ngayKetThuc: '2027-01-01',
    muiGio: 'America/New_York',
  })
  expect([30, 31, 32, 33].map((d) => onDay(m3, new Date(2026, 11, d)))).toEqual([
    false,
    true,
    true,
    false,
  ])
  const leap = project({ ...base, ngayBatDau: '2028-02-29', ngayKetThuc: '2028-02-29' })
  expect([28, 29, 30].map((d) => onDay(leap, new Date(2028, 1, d)))).toEqual([false, true, false])
  expect(addMonths(new Date(2027, 0, 31), 1).getDate()).toBe(28)
  expect(() => project(base)).toThrow()
})
test('F4.4 06:30, 22:30, qua đêm và kết thúc đúng nửa đêm', () => {
  const late = project({
    ...base,
    gioBatDau: '2026-12-16T16:30:00Z',
    gioKetThuc: '2026-12-17T00:30:00+07:00',
  })
  const r = layoutDay([item(2, '06:30', '07:00'), item(3, '22:30', '23:00'), late], day)
  expect(r.map((s) => [s.start, s.end])).toEqual([
    [390, 420],
    [1350, 1380],
    [1410, 1440],
  ])
  const next = new Date(2026, 11, 17)
  expect(layoutDay([late], next)[0]).toMatchObject({ start: 0, end: 30, event: { maSuKien: 1 } })
  expect(onDay(project({ ...late, gioKetThuc: '2026-12-17T00:00:00+07:00' }), next)).toBe(false)
})
