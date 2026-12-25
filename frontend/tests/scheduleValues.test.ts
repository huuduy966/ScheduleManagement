import { expect, test } from 'vitest'
import { displayScheduleValue, scheduleValue } from '../src/features/calendar/scheduleValues'

test('giữ ngày ISO khi nhập theo thứ tự ngày tháng năm và loại ngày không tồn tại', () => {
  expect(scheduleValue('29/02/2028', 'date')).toBe('2028-02-29')
  expect(scheduleValue('2028-02-29', 'date')).toBe('2028-02-29')
  expect(displayScheduleValue('2028-02-29', 'date')).toBe('29/02/2028')
  expect(scheduleValue('29/02/2027', 'date')).toBeUndefined()
  expect(scheduleValue('31/04/2026', 'date')).toBeUndefined()
})

test('tháng và giờ đúng định dạng sau khi nhập tay và giữ độ chính xác tới phút', () => {
  expect(scheduleValue('4/2026', 'month')).toBe('2026-04')
  expect(displayScheduleValue('2026-04', 'month')).toBe('04/2026')
  expect(scheduleValue('13/2026', 'month')).toBeUndefined()
  expect(scheduleValue('9:07', 'time')).toBe('09:07')
  expect(scheduleValue('24:00', 'time')).toBeUndefined()
})
