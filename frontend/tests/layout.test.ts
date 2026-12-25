import { test, expect } from 'vitest'
import { calendars, palette } from '../src/mocks/fixtures'
test('màu nhóm theo mã, giữ nguyên khi sắp xếp', () => {
  const toMap = (list: typeof calendars) =>
    Object.fromEntries(list.map((c) => [String(c.maNhom), palette(c.maNhom)]))
  const colors = toMap(calendars)
  expect(colors).toEqual({ null: 'personal', '10': 'blue', '20': 'green' })
  expect(toMap([...calendars].reverse())).toEqual(colors)
})
