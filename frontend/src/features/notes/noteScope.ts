import type { NoteDto } from '../../types/note'
import type { EventDto } from '../../types/event'

// null là cá nhân. undefined là thiếu thông tin, chỉ hiện ở Tất cả.
export function noteGroup(
  note: Pick<NoteDto, 'maNhom' | 'maSuKien'>,
  events: ReadonlyMap<number, Pick<EventDto, 'maNhom'>>,
) {
  if (note.maNhom != null) return note.maNhom
  if (note.maSuKien == null) return null
  return events.get(note.maSuKien)?.maNhom
}
