import { test, expect } from 'vitest'
import { transitionName, segmentKey } from '../src/features/calendar/calendarMotion'
import { eclipseCircle, milliseconds } from '../src/styles/motion'

test('F5.1 mỗi cặp chế độ có cùng thời lượng ở cả hai chiều', () => {
  expect(transitionName('Ngày', 'Ngày')).toBe('period')
  expect(transitionName('Ngày', 'Tuần')).toBe('day-week')
  expect(transitionName('Tuần', 'Ngày')).toBe('day-week')
  expect(transitionName('Tháng', 'Tuần')).toBe('week-month')
  expect(transitionName('Tuần', 'Tháng')).toBe('week-month')
  expect(transitionName('Ngày', 'Tháng')).toBe('day-month')
  expect(transitionName('Tháng', 'Ngày')).toBe('day-month')
})
test('F5.1 phân biệt hai đoạn của một ca qua đêm', () => {
  expect(segmentKey('35', '2026-12-09')).not.toBe(segmentKey('35', '2026-12-10'))
})
test('Thời lượng dùng chung nhận ms, s và 0', () => {
  expect(milliseconds(' 475ms ')).toBe(475)
  expect(milliseconds('.52s')).toBe(520)
  expect(milliseconds('0ms')).toBe(0)
})
test('F5.6 tâm nhật thực nằm giữa nút và đường tròn phủ góc xa nhất', () => {
  const c = eclipseCircle(new DOMRect(880, 20, 40, 40), 1000, 800)
  expect(c.x).toBe(900)
  expect(c.y).toBe(40)
  expect(c.radius).toBeCloseTo(Math.hypot(900, 760))
})
