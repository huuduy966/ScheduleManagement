import { SampleSettings } from '../mocks/SampleSettings'
import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import { Sidebar } from '../components/layout/Sidebar'
import { Toolbar } from '../components/layout/Toolbar'
import { Dialog, Modal, Toast } from '../components/ui/Feedback'
import { Input, Button } from '../components/ui/Controls'
import { useNarrow } from '../hooks/useNarrow'
import { useCalendar } from '../features/calendar/useCalendar'
import { CalendarGrid } from '../features/calendar/CalendarGrid'
import type { CalendarItem } from '../features/calendar/calendarLayout'
import { createMock } from '../mocks/eventService'
import { QuickCreate } from '../features/events/EventForm'
import { EventDetails } from '../features/events/EventDetails'
import type { Slot } from '../features/events/draft'
import { fixtures } from '../mocks/fixtures'
import '../features/calendar/colors.css'
import css from './calendar.module.css'

function initialSidebar() {
  try {
    return localStorage.getItem('astral.sidebar') !== 'closed'
  } catch {
    return true
  }
}
const hints: Record<string, string> = {
  'Ghi chú': 'Chức năng ghi chú sẽ có ở FE-6.',
  'Nhóm của tôi': 'Các lịch bạn được xem nằm ở thanh bên. Quản lý thành viên sẽ có ở FE-6.',
  'Đồng bộ': 'Lịch mẫu chưa kết nối với Google Calendar.',
  'Thêm lịch': 'Bạn có thể bật hoặc tắt từng lịch mẫu bên dưới. Quản lý nhóm sẽ có ở FE-6.',
}
export default function CalendarPage() {
  const [db] = useState(() => createMock(fixtures()))
  const [user, setUser] = useState(101)
  if ((import.meta.env.VITE_DATA_SOURCE || 'mock') !== 'mock')
    return <p role="alert">Bản thử chỉ hỗ trợ VITE_DATA_SOURCE=mock. Chưa thể đọc dữ liệu thật.</p>
  return <Session key={user} db={db} user={user} setUser={setUser} />
}
function Session({
  db,
  user,
  setUser,
}: {
  db: ReturnType<typeof createMock>
  user: number
  setUser: (id: number) => void
}) {
  const calendar = useCalendar(db, user)
  const { change } = calendar
  const { undo, clear } = change
  const narrow = useNarrow()
  const [expanded, setExpanded] = useState(initialSidebar)
  const [drawer, setDrawer] = useState(false)
  const [panel, setPanel] = useState<CalendarItem | string | null>(null)
  const [slot, setSlot] = useState<Slot>()
  const [notice, setNotice] = useState('')
  const [expired, setExpired] = useState(false)
  const [query, setQuery] = useState('')
  useEffect(() => {
    if (change.pending || change.notice) setNotice('')
  }, [change.pending, change.notice])
  useEffect(() => {
    if (!narrow) setDrawer(false)
  }, [narrow])
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.repeat ||
        panel ||
        drawer ||
        document.querySelector('dialog[open],[data-drag]') ||
        (e.target instanceof HTMLElement &&
          (e.target.isContentEditable || e.target.closest('input,textarea,select')))
      )
        return
      if (
        undo &&
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'z'
      ) {
        e.preventDefault()
        void undo()
        return
      }
      if (e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        clear()
        setPanel('Tạo mới')
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [panel, drawer, undo, clear])
  function toggle() {
    if (narrow) {
      setDrawer(!drawer)
      return
    }
    setExpanded(!expanded)
    try {
      localStorage.setItem('astral.sidebar', expanded ? 'closed' : 'open')
    } catch {
      /* Dùng trạng thái trong phiên. */
    }
  }
  const { refresh } = calendar
  const close = () => {
    setPanel(null)
    setSlot(undefined)
  }
  const finish = useCallback(
    (notice: string, status?: number) => {
      setPanel(null)
      setSlot(undefined)
      setDrawer(false)
      setNotice(notice)
      if (status === 401) setExpired(true)
      else refresh()
    },
    [refresh],
  )
  function show(panel: CalendarItem | string) {
    if (typeof panel !== 'string' && panel.maSuKien === change.pending) return
    clear()
    setPanel(panel)
    setNotice('')
  }
  const closeDrawer = () => setDrawer(false)
  const matches = calendar.visible.filter((e) =>
    e.tieuDe.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')),
  )
  if (change.expired) return <p role="alert">Phiên đăng nhập đã hết hạn.</p>
  if (expired) return <p role="alert">{notice}</p>
  return (
    <div className={css.layout}>
      {!narrow && (
        <div className={css.rail} inert={!expanded} data-expanded={expanded}>
          <Sidebar calendar={calendar} show={show} />
        </div>
      )}
      <main className={css.workspace}>
        <Toolbar
          calendar={calendar}
          toggle={toggle}
          expanded={narrow ? drawer : expanded}
          search={() => {
            setQuery('')
            show('Tìm kiếm')
          }}
        />
        {calendar.error ? (
          <div role="alert">
            {calendar.error}
            <Button onClick={calendar.refresh}>Thử lại</Button>
          </div>
        ) : (
          <CalendarGrid
            calendar={calendar}
            show={show}
            create={(selection) => {
              setSlot(selection)
              show('Tạo mới')
            }}
          />
        )}
        {calendar.loading && (
          <span className={css.state} role="status">
            Đang tải lịch…
          </span>
        )}
        {!calendar.loading && !calendar.error && !calendar.visible.length && (
          <span className={css.state} role="status">
            Chưa có sự kiện trong kỳ này.
          </span>
        )}
      </main>
      {narrow && drawer && (
        <Modal label="Thanh bên" className={css.drawer} onClose={closeDrawer}>
          <Sidebar calendar={calendar} close={closeDrawer} show={show} />
        </Modal>
      )}
      {!panel &&
        !drawer &&
        (change.pending ? (
          <Toast key="saving" message="Đang lưu thay đổi…" pending />
        ) : change.notice && !calendar.loading ? (
          <Toast
            key={change.notice.text}
            message={change.notice.text}
            undo={undo}
            failed={change.notice.failed}
          />
        ) : (
          notice && <Toast key={notice} message={notice} />
        ))}
      {panel === 'Tạo mới' ? (
        <QuickCreate
          calendar={calendar}
          service={calendar.personal}
          slot={slot ?? { date: calendar.date, start: 9 * 60 }}
          close={close}
          finish={finish}
        />
      ) : panel && typeof panel !== 'string' ? (
        <EventDetails calendar={calendar} item={panel} close={close} finish={finish} />
      ) : (
        panel && (
          <Dialog label={panel} onClose={close}>
            {panel === 'Cài đặt' ? (
              <SampleSettings
                calendar={calendar}
                apply={(id) => {
                  close()
                  closeDrawer()
                  calendar.refresh()
                  setUser(id)
                }}
              />
            ) : panel === 'Tìm kiếm' ? (
              <>
                <Input
                  data-initial
                  label="Tìm trong các lịch mẫu đang bật"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <div className={css.results}>
                  {matches.length === 0 && <p>Không tìm thấy sự kiện.</p>}
                  {matches.map((e) => (
                    <Button
                      key={e.maSuKien}
                      onClick={() => {
                        show(e)
                      }}
                    >
                      {format(e.date, 'dd/MM')} · {e.tieuDe}
                    </Button>
                  ))}
                </div>
              </>
            ) : (
              <p>{hints[panel]}</p>
            )}
          </Dialog>
        )
      )}
    </div>
  )
}
