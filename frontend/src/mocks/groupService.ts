import type { AddMemberRequest, GroupDto } from '../types/group'
import type { UserDto } from '../types/user'
import type { EventDto } from '../types/event'
import { validName } from './authService'
export function groupService(events: EventDto[]) {
  const shared = new Set([10, 20])
  const listeners = new Set<(owner: number) => void>()
  function changed(owner: number) {
    for (const listener of listeners) listener(owner)
  }
  const groups = [
    { id: 10, name: 'Nhóm SOA', owner: 101, ids: [102, 103] },
    { id: 20, name: 'Nhóm học HSK', owner: 104, ids: [101] },
  ].map((g) => ({ ...g, ngayTao: new Date().toISOString(), ngaySua: new Date().toISOString() }))
  let next = 21
  const find = (id: number) => groups.find((g) => g.id === id)
  const canManage = (user: number, id: number) => find(id)?.owner === user
  const member = (user: number, id: number) => !!find(id)?.ids.includes(user)
  function managed(user: number, id: number) {
    const g = find(id)
    if (!g || g.owner !== user) throw Error('Bạn không có quyền quản lý nhóm này.')
    return g
  }
  function list(user: number): GroupDto[] {
    return groups
      .filter((g) => g.owner === user || g.ids.includes(user))
      .map((g) => ({
        maNhom: g.id,
        tenNhom: g.name,
        maTruongNhom: g.owner,
        laTruongNhom: g.owner === user,
        moLichChung: shared.has(g.id),
        soThanhVien: g.ids.length + 1,
        ngayTao: g.ngayTao,
        ngaySua: g.ngaySua,
      }))
  }
  function share(user: number, id: number, open: boolean) {
    managed(user, id).ngaySua = new Date().toISOString()
    if (open) shared.add(id)
    else shared.delete(id)
    changed(user)
  }
  function save(user: number, name: string, open: boolean, id?: number) {
    const title = validName(name)
    if (id === undefined) {
      id = next++
      const now = new Date().toISOString()
      groups.push({ id, name: title, owner: user, ids: [], ngayTao: now, ngaySua: now })
    } else managed(user, id).name = title
    share(user, id, open)
    return id
  }
  function remove(user: number, id: number) {
    groups.splice(groups.indexOf(managed(user, id)), 1)
    shared.delete(id)
    for (let i = events.length - 1; i >= 0; i--) if (events[i].maNhom === id) events.splice(i, 1)
    changed(user)
  }
  function add(user: number, id: number, data: AddMemberRequest, users: UserDto[]) {
    const group = managed(user, id)
    if ((data.maND !== undefined) === (data.email !== undefined))
      throw Error('Chọn đúng một email hoặc mã người dùng.')
    const person = users.find(
      (u) => u.maND === data.maND || u.email === data.email?.trim().toLowerCase(),
    )
    if (!person) throw Error('Không tìm thấy tài khoản.')
    if (group.owner === person.maND || group.ids.includes(person.maND))
      throw Error('Đã là thành viên.')
    group.ids.push(person.maND)
    changed(user)
  }
  function kick(user: number, id: number, who: number) {
    const g = managed(user, id)
    if (!g.ids.includes(who)) throw Error('Không thể gỡ người này.')
    g.ids = g.ids.filter((n) => n !== who)
    for (const event of events)
      if (event.maNhom === id && event.danhSachNguoiXem)
        event.danhSachNguoiXem = event.danhSachNguoiXem.filter((n) => n !== who)
    changed(user)
  }
  return {
    subscribe(listener: (owner: number) => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    changed,
    shared,
    canManage,
    member,
    list,
    save,
    share,
    remove,
    add,
    kick,
    members: (user: number, id: number) => [...managed(user, id).ids],
  }
}
