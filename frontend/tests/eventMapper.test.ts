import { expect, test } from 'vitest'
import {
  toCreateRequest,
  toUpdateRequest,
  validateRequest,
} from '../src/features/events/eventMapper'
const m1 = {
  tieuDe: ' Học phát triển phần mềm ',
  gioBatDau: '2026-12-16T08:00:00+07:00',
  gioKetThuc: '2026-12-16T10:00:00+07:00',
}
test('F4.5/6 chỉ lấy dữ liệu được ghi', () => {
  const post = toCreateRequest({
    ...m1,
    maNhom: null,
    maSuKien: 6,
    mau: 'đỏ',
    diaDiem: 'A',
    trangThaiDongBo: 'NoiBo',
  })
  expect(post).toEqual({ ...m1, tieuDe: m1.tieuDe.trim() })
  expect(toCreateRequest({ ...m1, tieuDe: 'á'.repeat(255) }).tieuDe).toHaveLength(255)
  expect(
    toCreateRequest({ tieuDe: 'A', ngayBatDau: '2028-02-29', ngayKetThuc: '2028-02-29' }),
  ).toBeTruthy()
  expect(toUpdateRequest({ ...m1, maNhom: 10 })).not.toHaveProperty('maNhom')
})
test('F4.6 phân biệt sai định dạng và thứ tự', () => {
  for (const bad of [
    { tieuDe: '  ' },
    { tieuDe: 'a'.repeat(256) },
    { muiGio: 'Invalid/Zone' },
    { gioBatDau: '2026-12-16T08:00:00' },
    { gioBatDau: '2026-12-16T08:00Z' },
    { ngayBatDau: '2026-12-16' },
    { gioKetThuc: null },
  ]) {
    expect(() => toCreateRequest({ ...m1, ...bad })).toThrowError(
      expect.objectContaining({ status: 400 }),
    )
  }
  for (const wrong of [
    { ...m1, gioKetThuc: '2026-12-16T01:00:00Z' },
    { tieuDe: 'A', ngayBatDau: '2027-01-01', ngayKetThuc: '2026-12-31' },
  ]) {
    expect(() => validateRequest(wrong, 'PUT')).toThrowError(
      expect.objectContaining({ status: 422 }),
    )
  }
})
