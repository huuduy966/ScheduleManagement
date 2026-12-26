import { test, expect } from 'vitest'
import { noteGroup } from '../src/features/notes/noteScope'

const events = new Map([
  [1, { maNhom: null }],
  [2, { maNhom: 12 }],
])
test('Ghi chú độc lập và sự kiện riêng cùng thuộc Cá nhân', () => {
  expect(noteGroup({ maNhom: null, maSuKien: null }, events)).toBeNull()
  expect(noteGroup({ maNhom: null, maSuKien: 1 }, events)).toBeNull()
})
test('Nhận diện nhóm trực tiếp và qua sự kiện', () => {
  expect(noteGroup({ maNhom: 10, maSuKien: null }, events)).toBe(10)
  expect(noteGroup({ maNhom: null, maSuKien: 2 }, events)).toBe(12)
})
test('Không coi sự kiện thiếu dữ liệu là cá nhân', () => {
  expect(noteGroup({ maNhom: null, maSuKien: 99 }, events)).toBeUndefined()
})
