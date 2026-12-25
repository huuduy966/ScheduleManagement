import { useCallback, useEffect, useState } from 'react'
import { addDays } from 'date-fns'
import { PenLine } from 'lucide-react'
import { Workspace, Confirm, css } from '../components/layout/Workspace'
import { Button, Input } from '../components/ui/Controls'
import { Toast } from '../components/ui/Feedback'
import NoteEditor from '../features/notes/NoteEditor'
import { useSession } from '../features/auth/SessionProvider'
import { isProblem, message } from '../services/eventService'
import type { EventDto } from '../types/event'
import type { NoteDto } from '../types/note'

export default function NotesPage() {
  const { client, id, groups } = useSession()
  const [noteRows, setNoteRows] = useState<NoteDto[]>([])
  const [eventRows, setEventRows] = useState<EventDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [edit, setEdit] = useState<NoteDto | 'new'>()
  const [remove, setRemove] = useState<NoteDto>()
  const [notice, setNotice] = useState('')

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (client.mode === 'mock') {
        const [notes, events] = await Promise.all([
          client.notes.list(),
          Promise.resolve(client.mockDb?.readable(id) ?? []),
        ])
        setNoteRows(notes)
        setEventRows(events)
        setLoading(false)
        return
      }
      const now = new Date()
      const range = {
        from: addDays(now, -180).toISOString(),
        to: addDays(now, 180).toISOString(),
      }
      const [personalNotes, personalEvents, groupNotesRes, groupEventsRes] = await Promise.all([
        client.notes.list(),
        client.events.list(range),
        Promise.allSettled(groups.map((g) => client.notes.list({ maNhom: g.maNhom }))),
        Promise.allSettled(groups.map((g) => client.events.list(range, g.maNhom))),
      ])
      const events: EventDto[] = [...personalEvents]
      for (const res of groupEventsRes) {
        if (res.status === 'fulfilled') events.push(...res.value)
      }
      const groupEventNotesRes = await Promise.allSettled(
        events
          .filter((e) => e.maNhom != null)
          .map((e) => client.notes.list({ maSuKien: e.maSuKien })),
      )
      const map = new Map<number, NoteDto>()
      for (const n of personalNotes) map.set(n.maGhiChu, n)
      for (const res of groupNotesRes) {
        if (res.status === 'fulfilled') for (const n of res.value) map.set(n.maGhiChu, n)
      }
      for (const res of groupEventNotesRes) {
        if (res.status === 'fulfilled') for (const n of res.value) map.set(n.maGhiChu, n)
      }
      setEventRows(events)
      setNoteRows(Array.from(map.values()).sort((a, b) => b.maGhiChu - a.maGhiChu))
    } catch (err) {
      setError(
        isProblem(err)
          ? message(err)
          : err instanceof Error
            ? err.message
            : 'Không thể tải ghi chú.',
      )
    } finally {
      setLoading(false)
    }
  }, [client, id, groups])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const eventsMap = new Map(eventRows.map((e) => [e.maSuKien, e]))
  const groupsMap = new Map(groups.map((g) => [g.maNhom, g]))

  function canEditNote(n: NoteDto) {
    if (n.maNhom !== null) return !!groupsMap.get(n.maNhom)?.laTruongNhom
    if (n.maSuKien !== null) {
      const ev = eventsMap.get(n.maSuKien)
      if (ev?.maNhom != null) return !!groupsMap.get(ev.maNhom)?.laTruongNhom
    }
    return n.maNguoiViet === id
  }

  const result = noteRows.filter((n) =>
    (n.noiDung + ' ' + (eventsMap.get(n.maSuKien ?? 0)?.tieuDe ?? ''))
      .toLocaleLowerCase('vi')
      .includes(query.trim().toLocaleLowerCase('vi')),
  )

  return (
    <Workspace title="Ghi chú">
      <section>
        <Input
          label="Tìm ghi chú"
          placeholder="Nội dung hoặc tên sự kiện"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className={css.actions}>
          <Button
            primary
            onClick={() => {
              setNotice('')
              setEdit('new')
            }}
          >
            <PenLine size={16} />
            Viết ghi chú
          </Button>
        </div>
      </section>
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Đang tải ghi chú…</p>}
      {!loading && !result.length && (
        <section>
          {query
            ? 'Không tìm thấy ghi chú.'
            : 'Chưa có ghi chú. Viết vài dòng cho lịch trình của bạn.'}
        </section>
      )}
      <div className={css.cards}>
        {result.map((n) => {
          const [label, ...lines] = n.noiDung.split('\n')
          return (
            <article key={n.maGhiChu}>
              <small>
                {eventsMap.get(n.maSuKien ?? 0)?.tieuDe ??
                  groupsMap.get(n.maNhom ?? 0)?.tenNhom ??
                  'Độc lập'}
              </small>
              <h2>{label}</h2>
              <p style={{ whiteSpace: 'pre-wrap' }}>{lines.join('\n')}</p>
              {canEditNote(n) && (
                <div className={css.actions}>
                  <Button
                    onClick={() => {
                      setNotice('')
                      setEdit(n)
                    }}
                  >
                    Chỉnh sửa
                  </Button>
                  <Button
                    onClick={() => {
                      setNotice('')
                      setRemove(n)
                    }}
                  >
                    Xóa
                  </Button>
                </div>
              )}
            </article>
          )
        })}
      </div>
      {edit && (
        <NoteEditor
          note={edit === 'new' ? undefined : edit}
          events={eventRows}
          close={() => setEdit(undefined)}
          done={async () => {
            setEdit(undefined)
            await loadAll()
            setNotice('Đã lưu ghi chú.')
          }}
        />
      )}
      {remove && (
        <Confirm
          title={'Xóa ghi chú “' + remove.noiDung.split('\n')[0].slice(0, 50) + '”?'}
          close={() => setRemove(undefined)}
          accept={async () => {
            try {
              await client.notes.remove(remove.maGhiChu)
              await loadAll()
              setNotice('Đã xóa ghi chú.')
            } catch (err) {
              setError(isProblem(err) ? message(err) : 'Không thể xóa ghi chú.')
            }
          }}
        />
      )}
      {notice && <Toast key={notice} message={notice} />}
    </Workspace>
  )
}
