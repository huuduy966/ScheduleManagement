import type { MockCalendar } from './eventService'
import type { UserDto } from '../types/user'
import type { SyncResultDto } from '../types/sync'
export function syncService(db: MockCalendar) {
  const results = new Map<string, SyncResultDto>()
  const key = (user: UserDto, group: number | null) => user.maND + '/' + group
  function link(user: UserDto, enabled: boolean) {
    user.daLienKetGoogle = enabled
    user.emailGoogle = enabled ? user.email : null
    if (!enabled)
      for (const id of results.keys()) if (id.startsWith(user.maND + '/')) results.delete(id)
  }
  function run(user: UserDto, group: number | null) {
    if (!user.daLienKetGoogle) throw Error('Hãy liên kết Google trước.')
    const id = key(user, group)
    const rows = db.syncRows(user.maND, group)
    const pending = rows.filter((e) => e.trangThaiDongBo !== 'DaDongBo')
    // Mẫu M0 mô phỏng lỗi và chờ đối soát ở lượt đầu. Lần sau chỉ xử lý phần còn lại.
    const first = !results.has(id) && pending.length >= 3
    pending.forEach((e, i) => {
      e.trangThaiDongBo =
        first && i === 0 ? 'LoiDongBo' : first && i === 1 ? 'ChoDoiSoat' : 'DaDongBo'
    })
    const result: SyncResultDto = {
      trangThai: first ? 'ChuaHoanTat' : 'HoanTat',
      soSuKienDayLen: pending.filter((e) => e.trangThaiDongBo === 'DaDongBo').length,
      soSuKienKeoVe: 0,
      soChoDoiSoat: rows.filter((e) => e.trangThaiDongBo === 'ChoDoiSoat').length,
      soLoi: rows.filter((e) => e.trangThaiDongBo === 'LoiDongBo').length,
      thoiDiemDongBo: new Date().toISOString(),
    }
    results.set(id, result)
    return result
  }
  return { link, run, last: (u: UserDto, g: number | null) => results.get(key(u, g)) }
}
