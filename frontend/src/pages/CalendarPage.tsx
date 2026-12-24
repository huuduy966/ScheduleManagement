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
  'Nhóm của tôi':
    'Bạn đang xem lịch mẫu của nhóm SOA và nhóm học HSK. Quản lý thành viên sẽ có ở FE-6.',
  'Đồng bộ': 'Lịch mẫu chưa kết nối với Google Calendar.',
  'Thêm lịch': 'Bạn có thể bật hoặc tắt từng lịch mẫu bên dưới. Quản lý nhóm sẽ có ở FE-6.',
  'Cài đặt':
    'Đổi sáng tối bằng nút mặt trăng hoặc mặt trời trên thanh công cụ. Lựa chọn sẽ được lưu trên thiết bị này.',
}
export default function CalendarPage() {
  const [db] = useState(() => createMock(fixtures()))
  const calendar = useCalendar(db, 101)
  const narrow = useNarrow()
  const [expanded, setExpanded] = useState(initialSidebar)
  const [drawer, setDrawer] = useState(false)
  const [panel, setPanel] = useState<CalendarItem | string | null>(null)
  const [slot, setSlot] = useState<Slot>()
  const [notice, setNotice] = useState('')
  const [expired, setExpired] = useState(false)
  const [query, setQuery] = useState('')
  useEffect(() => {
    if (!narrow) setDrawer(false)
  }, [narrow])
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (
        e.key.toLowerCase() === 'n' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.isComposing &&
        !panel &&
        !drawer &&
        !document.querySelector('dialog[open]') &&
        !e.repeat
      )
        setPanel('Tạo mới')
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [panel, drawer])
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
      setNotice(notice)
      if (status === 401) setExpired(true)
      refresh()
    },
    [refresh],
  )
  function show(panel: CalendarItem | string) {
    setPanel(panel)
    setNotice('')
  }
  const closeDrawer = () => setDrawer(false)
  const matches = calendar.visible.filter((e) =>
    e.tieuDe.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')),
  )
  if ((import.meta.env.VITE_DATA_SOURCE || 'mock') !== 'mock')
    return <p role="alert">Bản FE-4 chỉ hỗ trợ VITE_DATA_SOURCE=mock. Chưa thể đọc dữ liệu thật.</p>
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
            setPanel('Tìm kiếm')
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
            create={(date, hour) => {
              setSlot({ date, hour })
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
      {notice && <Toast message={notice} />}
      {panel === 'Tạo mới' ? (
        <QuickCreate
          service={calendar.personal}
          slot={slot ?? { date: calendar.date, hour: 9 }}
          close={close}
          finish={finish}
        />
      ) : panel && typeof panel !== 'string' ? (
        <EventDetails calendar={calendar} item={panel} close={close} finish={finish} />
      ) : (
        panel && (
          <Dialog label={panel} onClose={close}>
            {panel === 'Tìm kiếm' ? (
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
