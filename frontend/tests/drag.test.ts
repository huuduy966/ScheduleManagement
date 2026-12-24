import { expect, test } from 'vitest'
import { initialDraft } from '../src/features/events/draft'
import { createMock } from '../src/mocks/eventService'
import { fixtures } from '../src/mocks/fixtures'
import { layoutDay, project } from '../src/features/calendar/calendarLayout'
import {
  gesture,
  edge,
  editMode,
  selection,
  changeTime,
  saveChange,
  scrollSpeed,
} from '../src/features/calendar/drag'

const day = '2026-12-16'
const rows = fixtures(new Date(2026, 11, 16))
const event = (id: number) => project(rows.find((e) => e.maSuKien === id)!)
test('F5.2 phân biệt click, kéo, vuốt và nhấn giữ', () => {
  expect(gesture(3, 4, false)).toBe('wait')
  expect(gesture(6, 0, false)).toBe('drag')
  expect(gesture(0, -6, true)).toBe('swipe')
  expect(gesture(0, 2, true)).toBe('wait')
  expect(edge(2, 58, false)).toBe('start')
  expect(edge(57, 58, true)).toBe('end')
  expect(edge(12, 24, true)).toBe('move')
})
test('F5.2 chỉ cuộn gần mép, tốc độ tăng dần có giới hạn', () => {
  expect(scrollSpeed(100)).toBe(0)
  expect(scrollSpeed(2)).toBeGreaterThan(scrollSpeed(30))
  expect(scrollSpeed(-50)).toBeLessThanOrEqual(13)
})
test('F5.2 chỉ kéo mép thật của ca trực qua đêm', () => {
  const night = event(35)
  const [first] = layoutDay([night], new Date(2026, 11, 9))
  const [last] = layoutDay([night], new Date(2026, 11, 10))
  expect(editMode(first, 1, 27, false)).toBe('start')
  expect(editMode(first, 26, 27, false)).toBe('move')
  expect(editMode(last, 1, 27, false)).toBe('move')
  expect(editMode(last, 26, 27, false)).toBe('end')
})
test('F5.3 chọn hai hướng, căn 15 phút, kết thúc đúng nửa đêm', () => {
  expect(selection(749, 658)).toEqual({ start: 660, end: 750 })
  expect(selection(660, 751)).toEqual({ start: 660, end: 750 })
  const draft = initialDraft({ date: new Date(2026, 11, 31), ...selection(1438, 1440) })
  expect([draft.ngayKetThuc, draft.gioKetThuc]).toEqual(['2027-01-01', '00:00'])
})
test('F5.2 không ép thẻ 10 phút thành 30 phút, không đảo hai đầu', () => {
  const short = project({ ...event(6), gioKetThuc: day + 'T08:10:00+07:00' })
  const moved = changeTime(short, 'move', day, 490, day, 517)!
  expect(moved.start).toBe(510)
  expect(moved.end).toBe(520)
  expect(changeTime(short, 'start', day, 480, day, 510)).toBeNull()
  expect(changeTime(short, 'end', day, 490, day, 450)).toBeNull()
  expect(changeTime(short, 'move', day, 485, day, 490)).toBe(short)
})
test('F5.2 kéo đoạn sau nửa đêm giữ trọn ca và giây gốc', () => {
  const original = project({ ...event(35), gioBatDau: '2026-12-09T23:30:32+07:00' })
  const moved = changeTime(original, 'move', '2026-12-10', 10, '2026-12-11', 26)!
  expect([moved.from, moved.to, moved.start, moved.end]).toEqual([
    '2026-12-10',
    '2026-12-11',
    1425,
    45,
  ])
  expect(new Date(moved.gioBatDau!).getSeconds()).toBe(32)
  expect(original.start).toBe(1410)
})
test('F5.2 chỉ một PUT nhóm, không đổi lịch hoặc người xem', async () => {
  const db = createMock(rows)
  const moved = changeTime(event(7), 'move', day, 870, '2026-12-17', 903)!
  const saved = await saveChange(db.groups(101), moved)
  expect([saved.maNhom, saved.danhSachNguoiXem]).toEqual([10, [102]])
  expect(db.history).toHaveLength(1)
  expect(db.history[0].method).toBe('PUT')
  expect(Object.keys(db.history[0].body!).sort()).toEqual(['gioBatDau', 'gioKetThuc', 'tieuDe'])
  console.log(db.history)
})
