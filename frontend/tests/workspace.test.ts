import { test, expect } from 'vitest'
import { accounts } from '../src/mocks/authService'
import { createMock } from '../src/mocks/eventService'
import { fixtures } from '../src/mocks/fixtures'
import { noteService } from '../src/mocks/noteService'
import { syncService } from '../src/mocks/syncService'
const setup = () => createMock(fixtures(new Date(2026, 11, 16)))
test('F6.1 giới hạn, trùng email, mật khẩu nguyên khoảng trắng và cập nhật nguyên tử', () => {
  const a = accounts()
  const input = { hoTen: 'a'.repeat(255), email: 'a@example.test', matKhau: ' 123456 ' }
  for (const hoTen of [' ', 'a'.repeat(256)])
    expect(() => a.register({ ...input, hoTen })).toThrow()
  for (const matKhau of ['abcd123', 'x'.repeat(101)])
    expect(() => a.register({ ...input, matKhau })).toThrow()
  expect(() => a.register({ ...input, email: 'a'.repeat(255) + '@test.vn' })).toThrow()
  const u = a.register(input)
  expect(() => a.register(input)).toThrow()
  expect(() => a.update(u, { hoTen: 'B', matKhauMoi: '12345678' })).toThrow()
  expect(u.hoTen).toBe(input.hoTen)
  a.update(u, { hoTen: 'B', matKhauCu: input.matKhau, matKhauMoi: 'x'.repeat(100) })
  expect(() => a.login(input)).toThrow()
  expect(a.login({ ...input, matKhau: 'x'.repeat(100) }).hoTen).toBe('B')
})
test('F6.2 biên ghi chú, quyền, mô tả gốc và thu hồi', () => {
  const db = setup(),
    notes = noteService(db)
  const data = { noiDung: 'a', maNhom: null, maSuKien: 7 }
  const before = db.readable(102).find((e) => e.maSuKien === 7)
  for (const noiDung of ['', '  ', 'x'.repeat(2001)])
    expect(() => notes.create(102, { ...data, noiDung })).toThrow()
  expect(() => notes.create(101, { ...data, maNhom: 10 })).toThrow()
  expect(() => notes.create(102, { ...data, maNhom: 10, maSuKien: null })).toThrow()
  notes.create(102, data)
  notes.change(102, 1, 'x'.repeat(2000))
  expect(notes.list(102)[0].noiDung).toHaveLength(2000)
  expect(db.readable(102).find((e) => e.maSuKien === 7)).toEqual(before)
  expect(() => notes.change(101, 1)).toThrow()
  db.teams.kick(101, 10, 102)
  expect(notes.list(102)).toEqual([])
  expect(() => notes.change(102, 1)).toThrow()
})
test('F6.3 quản lý và định danh', () => {
  const t = setup().teams,
    users = accounts().users
  for (const data of [{}, { email: users[3].email, maND: 104 }])
    expect(() => t.add(101, 10, data, users)).toThrow()
  expect(() => t.kick(101, 10, 101)).toThrow()
  expect(() => t.share(102, 10, false)).toThrow()
  expect(() => t.remove(102, 10)).toThrow()
  expect(() => t.save(101, ' ', true)).toThrow()
  expect(() => t.save(101, 'A'.repeat(256), false)).toThrow()
})
for (const shared of [true, false])
  for (const id of [101, 102, 103, 104])
    test('F6.4 M2 ' + id + ' chia sẻ ' + shared, async () => {
      const db = setup()
      db.teams.share(101, 10, shared)
      expect(db.teams.list(id).some((g) => g.maNhom === 10)).toBe(id !== 104)
      const rows = db.readable(id)
      expect(rows.some((e) => e.maSuKien === 7)).toBe(id === 101 || id === 102)
      expect(rows.some((e) => e.maSuKien === 4)).toBe(id === 101 || (shared && id !== 104))
      if (id !== 101) {
        expect(() => db.teams.members(id, 10)).toThrow()
        expect(rows.find((e) => e.maSuKien === 7)?.danhSachNguoiXem).toBeUndefined()
        await expect(db.groups(id).remove(7)).rejects.toMatchObject({ status: 403 })
      }
    })
test('F6.6 giới hạn đồng bộ và số thực', () => {
  const db = setup(),
    sync = syncService(db),
    u = accounts().users[0]
  expect(() => sync.run(u, null)).toThrow()
  sync.link(u, true)
  expect(() => sync.run(u, 20)).toThrow()
  const count = db.syncRows(101, null).length
  expect(sync.run(u, null)).toMatchObject({ soLoi: 1, soChoDoiSoat: 1, soSuKienDayLen: count - 2 })
  expect(sync.run(u, null).soSuKienDayLen).toBe(2)
  expect(db.syncRows(101, null)).toHaveLength(count)
  sync.link(u, false)
  expect(sync.last(u, null)).toBeUndefined()
})
