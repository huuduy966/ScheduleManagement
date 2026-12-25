import type { MockCalendar } from './eventService'
import type { CreateNoteRequest, NoteDto } from '../types/note'
export function noteService(db: MockCalendar) {
  let next = 1
  const notes: NoteDto[] = []
  function content(text: string) {
    const value = text.trim()
    if (!value || Array.from(value).length > 2000) throw Error('Nội dung cần từ 1 đến 2000 ký tự.')
    return value
  }
  function allowed(user: number, data: CreateNoteRequest, write = false) {
    if (data.maNhom !== null)
      return db.canManage(user, data.maNhom) || (!write && db.member(user, data.maNhom))
    return data.maSuKien === null || db.readable(user).some((e) => e.maSuKien === data.maSuKien)
  }
  function editable(user: number, n: NoteDto) {
    return allowed(user, n, true) && (n.maNhom !== null || n.maNguoiViet === user)
  }
  function list(user: number) {
    return notes
      .filter((n) => (n.maNhom !== null || n.maNguoiViet === user) && allowed(user, n))
      .map((n) => ({ ...n }))
  }
  function create(user: number, data: CreateNoteRequest) {
    if (data.maNhom !== null && data.maSuKien !== null)
      throw Error('Chỉ gắn một sự kiện hoặc một nhóm.')
    if (!allowed(user, data, true)) throw Error('Không còn quyền ghi chú.')
    const now = new Date().toISOString()
    notes.unshift({
      ...data,
      noiDung: content(data.noiDung),
      maGhiChu: next++,
      maNguoiViet: user,
      ngayTao: now,
      ngaySua: now,
    })
  }
  function change(user: number, id: number, text?: string) {
    const n = notes.find((n) => n.maGhiChu === id)
    if (!n || !editable(user, n)) throw Error('Không còn quyền sửa ghi chú.')
    if (text === undefined) notes.splice(notes.indexOf(n), 1)
    else {
      n.noiDung = content(text)
      n.ngaySua = new Date().toISOString()
    }
  }
  return { list, create, change, editable }
}
