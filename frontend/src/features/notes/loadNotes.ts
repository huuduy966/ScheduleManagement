import { addDays, addMonths, format, parseISO } from 'date-fns'
import type { AppClient } from '../../services'
import { isProblem } from '../../services/eventService'
import type { EventDto } from '../../types/event'
import type { NoteDto } from '../../types/note'

// API-09 chỉ trả ghi chú của một sự kiện nhóm mỗi lần. Không gửi đồng loạt
// hàng trăm request và không xếp thêm việc khi người dùng đã đổi màn hình.
async function batches<T, R>(items: T[], read: (item: T) => Promise<R>, signal: AbortSignal) {
  const result: R[] = []
  const width = 4
  for (let i = 0; i < items.length; i += width) {
    signal.throwIfAborted()
    const rows = await Promise.all(items.slice(i, i + width).map(read))
    result.push(...rows)
  }
  return result
}
export async function loadNotes(
  client: AppClient,
  id: number,
  groupIds: number[],
  month: string,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  if (client.mockDb) return { notes: await client.notes.list(), events: client.mockDb.readable(id) }
  const now = new Date()
  const range = month
    ? {
        from: month + '-01T00:00:00+07:00',
        to: format(addMonths(parseISO(month + '-01'), 1), 'yyyy-MM') + '-01T00:00:00+07:00',
      }
    : { from: addDays(now, -180).toISOString(), to: addDays(now, 180).toISOString() }
  const [personal, events] = await Promise.all([client.notes.list(), client.events.list(range)])
  const notes = new Map(personal.map((n) => [n.maGhiChu, n]))
  function include(rows: NoteDto[]) {
    for (const n of rows) notes.set(n.maGhiChu, n)
  }
  function unavailable(err: unknown) {
    return isProblem(err) && (err.status === 403 || err.status === 404)
  }
  const groups = await batches(
    groupIds,
    async (maNhom) => {
      try {
        const rows = await client.events.list(range, maNhom)
        return { rows, notes: await client.notes.list({ maNhom }) }
      } catch (err) {
        if (!unavailable(err)) throw err
      }
    },
    signal,
  )
  const teamEvents: EventDto[] = []
  for (const group of groups)
    if (group) {
      teamEvents.push(...group.rows)
      include(group.notes)
    }
  const visible = await batches(
    teamEvents,
    async (event) => {
      try {
        return { event, notes: await client.notes.list({ maSuKien: event.maSuKien }) }
      } catch (err) {
        if (!unavailable(err)) throw err
      }
    },
    signal,
  )
  for (const row of visible)
    if (row) {
      events.push(row.event)
      include(row.notes)
    }
  // Ghi chú cá nhân có thể trỏ ra ngoài kỳ. Chỉ đọc các ID còn thiếu, mỗi ID một lần.
  const known = new Set(events.map((e) => e.maSuKien))
  const missing = new Set<number>()
  for (const n of personal)
    if (n.maSuKien != null && !known.has(n.maSuKien)) missing.add(n.maSuKien)
  const extra = await batches(
    [...missing],
    async (key) => {
      try {
        return await client.events.get(key)
      } catch (err) {
        if (!unavailable(err)) throw err
      }
    },
    signal,
  )
  for (const event of extra)
    if (event) {
      known.add(event.maSuKien)
      events.push(event)
    }
  for (const n of personal)
    if (n.maSuKien != null && !known.has(n.maSuKien)) notes.delete(n.maGhiChu)
  return { events, notes: [...notes.values()].sort((a, b) => b.maGhiChu - a.maGhiChu) }
}
