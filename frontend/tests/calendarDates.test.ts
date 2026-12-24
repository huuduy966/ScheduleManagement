import { expect, test } from 'vitest'
import { visibleRange, inRange } from '../src/features/calendar/calendarDates'
const date = new Date(2026, 11, 16)
test('F4.8 Ngày, tuần thứ Hai, tháng gồm các ô ngoài tháng', () => {
  expect(visibleRange('Ngày', date)).toEqual({
    from: '2026-12-15T17:00:00.000Z',
    to: '2026-12-16T17:00:00.000Z',
  })
  expect(visibleRange('Tuần', date)).toEqual({
    from: '2026-12-13T17:00:00.000Z',
    to: '2026-12-20T17:00:00.000Z',
  })
  expect(visibleRange('Tháng', date)).toEqual({
    from: '2026-11-29T17:00:00.000Z',
    to: '2027-01-03T17:00:00.000Z',
  })
  const dst = visibleRange('Ngày', new Date(2026, 2, 8), 'America/New_York')
  expect(Date.parse(dst.to) - Date.parse(dst.from)).toBe(23 * 3600000)
})
test('F4.8 A/B chạm, C/D/E giao với tuần', () => {
  const range = visibleRange('Tuần', date)
  const ids = [
    [12, 14],
    [21, 22],
    [13, 15],
    [20, 22],
    [13, 22],
  ]
    .map(([a, b], i) => ({
      id: 'ABCDE'[i],
      gioBatDau: '2026-12-' + a + 'T00:00:00+07:00',
      gioKetThuc: '2026-12-' + b + 'T00:00:00+07:00',
    }))
    .filter((e) => inRange(e, range))
    .map((e) => e.id)
  expect(ids).toEqual(['C', 'D', 'E'])
  console.log(range, ids)
})
