import { useEffect, useState } from 'react'
import { loadNotes } from '../features/notes/loadNotes'
import { useShell } from '../components/layout/AppShell'
import styles from '../components/layout/context.module.css'
import { noteGroup } from '../features/notes/noteScope'
import { PenLine, Search, FileText, UserRound, Users, SearchX } from 'lucide-react'
import { Workspace, Confirm, css } from '../components/layout/Workspace'
import { Button } from '../components/ui/Controls'
import { Toast } from '../components/ui/Feedback'
import { ScheduleField } from '../features/calendar/ScheduleField'
import { scheduleValue } from '../features/calendar/scheduleValues'
import NoteEditor from '../features/notes/NoteEditor'
import { useSession } from '../features/auth/SessionProvider'
import { isProblem, message } from '../services/eventService'
import type { EventDto } from '../types/event'
import type { NoteDto } from '../types/note'

const filters = [
  ['Tất cả', FileText],
  ['Cá nhân', UserRound],
  ['Nhóm', Users],
] as const
type Filter = (typeof filters)[number][0]

export default function NotesPage() {
  const { closeDrawer } = useShell()
  const [filter, setFilter] = useState<Filter>('Tất cả')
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
    const ownerGroup = noteGroup(n, eventsMap)
    if (ownerGroup === undefined) return false
    return ownerGroup === null ? n.maNguoiViet === id : !!groupsMap.get(ownerGroup)?.laTruongNhom
  }

  const term = query.trim().toLocaleLowerCase('vi')
  const matching = noteRows.filter(
    (n) =>
      !term ||
      (n.noiDung + ' ' + (eventsMap.get(n.maSuKien ?? 0)?.tieuDe ?? ''))
        .toLocaleLowerCase('vi')
        .includes(term),
  )
  const buckets: Record<Filter, NoteDto[]> = { 'Tất cả': matching, 'Cá nhân': [], Nhóm: [] }
  for (const n of matching) {
    const group = noteGroup(n, eventsMap)
    if (group !== undefined) buckets[group === null ? 'Cá nhân' : 'Nhóm'].push(n)
  }
  const result = buckets[filter]
  const filtered = !!term || filter !== 'Tất cả' || !!month
  function clearFilters() {
    setFilter('Tất cả')
    setQuery('')
    setMonthInput('')
    setMonth('')
  }
  const action = (
    <Button
      primary
      disabled={loading || !!error}
      onClick={() => {
        closeDrawer()
        setNotice('')
        setEdit('new')
      }}
    >
      <PenLine size={16} />
      Viết ghi chú
    </Button>
  )
  const search = (
    <div className={styles.search}>
      <Search aria-hidden />
      <input
        type="search"
        aria-label="Tìm ghi chú"
        placeholder="Nội dung hoặc tên sự kiện"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
    </div>
  )
  const tools = (
    <div className={styles.panel} role="group" aria-label="Lọc ghi chú">
      <h2>Loại ghi chú</h2>
      {filters.map(([name, Icon]) => (
        <button
          key={name}
          className={styles.item}
          aria-pressed={name === filter}
          onClick={() => {
            setFilter(name)
            closeDrawer()
          }}
        >
          <Icon size={16} />
          {name}
          {!loading && !error && (
            <span aria-hidden className={styles.count}>
              {buckets[name].length}
            </span>
          )}
        </button>
      ))}
      {client.mode === 'api' && (
        <div className={styles.month}>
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
        </div>
      )}
    </div>
  )
  return (
    <Workspace title="Ghi chú" action={action} tools={tools} toolbar={search}>
      {filtered && !loading && !error && (
        <div className={styles.summary}>
          <span aria-live="polite">
            {filter} · {result.length} ghi chú
            {month && ' · ' + month.split('-').reverse().join('/')}
          </span>
          <button onClick={clearFilters}>Xóa bộ lọc</button>
        </div>
      )}
      {error && (
        <p role="alert">
          {error} <Button onClick={() => setRetry((n) => n + 1)}>Thử lại</Button>
        </p>
      )}
      {loading && <p role="status">Đang tải ghi chú…</p>}
      {!loading && !error && !result.length && (
        <div className={styles.empty}>
          <span>{filtered ? <SearchX size={26} /> : <PenLine size={26} />}</span>
          <h2>{filtered ? 'Không tìm thấy ghi chú.' : 'Chưa có ghi chú'}</h2>
          <p>
            {filtered ? 'Thử thay đổi từ khóa hoặc bộ lọc.' : 'Chọn “Viết ghi chú” để bắt đầu.'}
          </p>
        </div>
      )}
      <div className={css.cards}>
        {result.map((n) => {
          const [label, ...lines] = n.noiDung.split('\n')
          return (
            <article key={n.maGhiChu}>
              <small>
                {eventsMap.get(n.maSuKien ?? 0)?.tieuDe ??
                  groupsMap.get(n.maNhom ?? 0)?.tenNhom ??
                  (n.maSuKien != null ? 'Sự kiện không khả dụng' : 'Độc lập')}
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
            if (edit === 'new') {
              setQuery('')
              const group = noteGroup(saved, eventsMap)
              if ((filter === 'Nhóm' && group == null) || (filter === 'Cá nhân' && group !== null))
                setFilter('Tất cả')
            }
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
