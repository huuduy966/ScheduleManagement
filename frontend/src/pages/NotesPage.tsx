import { useEffect, useState } from 'react'
import { loadNotes } from '../features/notes/loadNotes'
import { PenLine } from 'lucide-react'
import { Workspace, Confirm, css } from '../components/layout/Workspace'
import { Button, Input } from '../components/ui/Controls'
import { Toast } from '../components/ui/Feedback'
import { ScheduleField } from '../features/calendar/ScheduleField'
import { scheduleValue } from '../features/calendar/scheduleValues'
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

  const [month, setMonth] = useState('')
  const [monthInput, setMonthInput] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setLoading(true)
    setError('')
    setNoteRows([])
    setEventRows([])
    setEdit(undefined)
    setRemove(undefined)
    // Đợi React hoàn tất lượt gắn giao diện, tránh tải hai lần ở StrictMode.
    Promise.resolve()
      .then(() =>
        loadNotes(
          client,
          id,
          groups.map((g) => g.maNhom),
          month,
          signal,
        ),
      )
      .then((data) => {
        if (signal.aborted) return
        setNoteRows(data.notes)
        setEventRows(data.events)
      })
      .catch((err) => {
        if (!signal.aborted) setError(isProblem(err) ? message(err) : 'Không thể tải ghi chú.')
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [client, id, groups, month, retry])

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
        {client.mode === 'api' && (
          <>
            <ScheduleField
              label="Tháng sự kiện"
              kind="month"
              value={monthInput}
              onChange={(value) => {
                setMonthInput(value)
                const parsed = scheduleValue(value, 'month')
                if (parsed || !value.trim()) setMonth(parsed ?? '')
              }}
            />
            <small>
              Ghi chú sự kiện nhóm và danh sách sự kiện theo tháng đã chọn. Để trống để xem 180 ngày
              trước và sau hôm nay.
            </small>
          </>
        )}
        <div className={css.actions}>
          <Button
            primary
            disabled={loading || !!error}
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
      {error && (
        <p role="alert">
          {error} <Button onClick={() => setRetry((n) => n + 1)}>Thử lại</Button>
        </p>
      )}
      {loading && <p role="status">Đang tải ghi chú…</p>}
      {!loading && !error && !result.length && (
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
          existing={noteRows}
          done={(saved) => {
            setEdit(undefined)
            setNoteRows((rows) => [saved, ...rows.filter((n) => n.maGhiChu !== saved.maGhiChu)])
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
              setNoteRows((rows) => rows.filter((n) => n.maGhiChu !== remove.maGhiChu))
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
