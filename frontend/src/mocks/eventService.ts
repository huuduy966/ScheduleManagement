import { groupService } from './groupService'
import type { CreateEventRequest, EventDto, DateRange, ViewerRequest } from '../types/event'
import { eventsUrl, problem, isProblem, type EventService } from '../services/eventService'
import { inRange, zone } from '../features/calendar/calendarDates'
import { validTime, validateRequest, toViewerRequest } from '../features/events/eventMapper'

type Entry = { method: string; url: string; body?: CreateEventRequest; status: number }
type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'
const copy = <T>(value: T): T => structuredClone(value)
export function createMock(seed: EventDto[]) {
  const rows = copy(seed)
  const history: Entry[] = []
  let next = Math.max(0, ...rows.map((e) => e.maSuKien)) + 1
  const teams = groupService(rows)
  const { shared, canManage, member } = teams
  function canRead(user: number, e: EventDto) {
    if (e.maNhom == null) return e.maNguoiTao === user
    if (canManage(user, e.maNhom)) return true
    if (!member(user, e.maNhom)) return false
    return e.cheDoXem === 'CongKhai'
      ? shared.has(e.maNhom)
      : e.cheDoXem === 'GioiHan' && !!e.danhSachNguoiXem?.includes(user)
  }
  function load(user: number, id: number, group: boolean, write = false) {
    if (!Number.isInteger(id) || id <= 0) throw problem(400)
    const e = rows.find((item) => item.maSuKien === id)
    if (!e) throw problem(404)
    if (
      group !== (e.maNhom != null) ||
      !canRead(user, e) ||
      (write && e.maNhom != null && !canManage(user, e.maNhom))
    )
      throw problem(403)
    return e
  }
  function publicView(user: number, e: EventDto) {
    const dto = copy(e)
    if (dto.maNhom == null || !canManage(user, dto.maNhom)) delete dto.danhSachNguoiXem
    return dto
  }
  function checkRange(range: DateRange) {
    if (!validTime(range.from) || !validTime(range.to)) throw problem(400)
    if (Date.parse(range.from) >= Date.parse(range.to)) throw problem(422)
    if ('maNhom' in range && range.maNhom != null) throw problem(403)
  }
  // Mỗi lần ghi thay cả cặp mốc. Trường không sửa giữ giá trị trước đó.
  function save(user: number, data: CreateEventRequest, group: boolean, id?: number) {
    validateRequest(data, id === undefined ? 'POST' : 'PUT')
    const old = id === undefined ? undefined : load(user, id, group, true)
    const maNhom = old?.maNhom ?? data.maNhom ?? null
    if (group) {
      if (!maNhom || !canManage(user, maNhom)) throw problem(403)
      if (!old) checkMembers(maNhom, toViewerRequest(data))
    } else if (
      maNhom != null ||
      data.danhSachNguoiXem?.length ||
      (data.cheDoXem != null && data.cheDoXem !== 'RiengTu')
    )
      throw problem(403)
    const now = new Date().toISOString()
    const row: EventDto = {
      maSuKien: old?.maSuKien ?? next++,
      maNguoiTao: user,
      maNhom,
      tieuDe: data.tieuDe.trim(),
      moTa: data.moTa === undefined ? (old?.moTa ?? null) : data.moTa,
      ngayBatDau: data.ngayBatDau ?? null,
      ngayKetThuc: data.ngayKetThuc ?? null,
      gioBatDau: data.gioBatDau ?? null,
      gioKetThuc: data.gioKetThuc ?? null,
      muiGio: 'muiGio' in data ? data.muiGio || zone : (old?.muiGio ?? zone),
      cheDoXem: old?.cheDoXem ?? data.cheDoXem ?? 'RiengTu',
      danhSachNguoiXem: copy(old?.danhSachNguoiXem ?? data.danhSachNguoiXem ?? null),
      trangThaiDongBo: 'NoiBo',
      ngayTao: old?.ngayTao ?? now,
      ngaySua: now,
    }
    if (old) rows[rows.indexOf(old)] = row
    else rows.push(row)
    return publicView(user, row)
  }
  function checkMembers(group: number, request: ViewerRequest) {
    if (request.danhSachMaND.some((id) => !member(id, group))) throw problem(403)
  }
  function service(user: number, group: boolean): EventService {
    async function run<T>(
      method: Method,
      action: () => T,
      id?: number,
      body?: CreateEventRequest,
      range?: DateRange,
    ) {
      const entry: Entry = {
        method,
        url: group ? 'mock:nhom' : eventsUrl(range, id),
        body: copy(body),
        status: method === 'POST' ? 201 : method === 'DELETE' ? 204 : 200,
      }
      try {
        if (!user) throw problem(401)
        return action()
      } catch (error) {
        entry.status = isProblem(error) ? error.status : 0
        throw error
      } finally {
        history.push(entry)
      }
    }
    return {
      list: (range) =>
        run(
          'GET',
          () => {
            checkRange(range)
            return rows
              .filter((e) => (e.maNhom != null) === group && canRead(user, e) && inRange(e, range))
              .map((e) => publicView(user, e))
          },
          undefined,
          undefined,
          range,
        ),
      get: (id) => run('GET', () => publicView(user, load(user, id, group)), id),
      create: (data) => run('POST', () => save(user, data, group), undefined, data),
      update: (id, data) => run('PUT', () => save(user, data, group, id), id, data),
      remove: (id) =>
        run(
          'DELETE',
          () => {
            rows.splice(rows.indexOf(load(user, id, group, true)), 1)
          },
          id,
        ),
    }
  }
  return {
    history,
    teams,
    readable: (user: number) =>
      rows.filter((e) => canRead(user, e)).map((e) => publicView(user, e)),
    calendars: (user: number) => [
      { maNhom: null, name: 'Cá nhân' },
      ...teams.list(user).map((g) => ({ maNhom: g.maNhom, name: g.tenNhom })),
    ],
    syncRows(user: number, group: number | null) {
      if (group !== null && !canManage(user, group)) throw Error('Chỉ trưởng nhóm được đồng bộ.')
      return rows.filter((e) => e.maNhom === group && canRead(user, e))
    },
    canManage,
    member,
    shared,
    personal: (user: number) => service(user, false),
    groups: (user: number) => service(user, true),
    async setViewers(user: number, id: number, request: ViewerRequest) {
      const e = load(user, id, true, true)
      const checked = toViewerRequest({
        tieuDe: e.tieuDe,
        cheDoXem: request.cheDoXem,
        danhSachNguoiXem: request.danhSachMaND,
      })
      checkMembers(e.maNhom!, checked)
      e.cheDoXem = checked.cheDoXem
      e.danhSachNguoiXem = checked.danhSachMaND
      e.ngaySua = new Date().toISOString()
      teams.changed(user)
      return publicView(user, e)
    },
  }
}
export type MockCalendar = ReturnType<typeof createMock>
