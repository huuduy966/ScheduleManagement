import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { Sidebar } from '../components/layout/Sidebar'
import { Toolbar } from '../components/layout/Toolbar'
import { Dialog, Modal } from '../components/ui/Feedback'
import { Input, Button } from '../components/ui/Controls'
import { useNarrow } from '../hooks/useNarrow'
import { timeLabel, useCalendar } from '../features/calendar/useCalendar'
import { CalendarGrid } from '../features/calendar/CalendarGrid'
import type { CalendarItem } from '../features/calendar/calendarLayout'
import { createMock } from '../mocks/eventService'
import { calendarName, fixtures } from '../mocks/fixtures'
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
  'Tạo mới': 'Tuần mẫu chỉ để xem. Tạo và sửa sự kiện sẽ có ở FE-4.',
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
        !e.repeat
      )
        setPanel('Tạo mới')
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [panel])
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
  const closeDrawer = () => setDrawer(false)
  const matches = calendar.visible.filter((e) =>
    e.tieuDe.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')),
  )
  if ((import.meta.env.VITE_DATA_SOURCE || 'mock') !== 'mock')
    return <p role="alert">Bản FE-4 chỉ hỗ trợ VITE_DATA_SOURCE=mock. Chưa thể đọc dữ liệu thật.</p>
  return (
    <div className={css.layout}>
      {!narrow && (
        <div className={css.rail} inert={!expanded} data-expanded={expanded}>
          <Sidebar calendar={calendar} show={setPanel} />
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
          <CalendarGrid calendar={calendar} show={setPanel} />
        )}
      </main>
      {narrow && drawer && (
        <Modal label="Thanh bên" className={css.drawer} onClose={closeDrawer}>
          <Sidebar calendar={calendar} close={closeDrawer} show={setPanel} />
        </Modal>
      )}
      {panel && (
        <Dialog
          label={typeof panel === 'string' ? panel : panel.tieuDe}
          onClose={() => setPanel(null)}
        >
          {typeof panel !== 'string' ? (
            <>
              <p>
                {calendarName(panel.maNhom)} · {format(panel.date, 'dd/MM/yyyy')}
              </p>
              <p>{timeLabel(panel)}</p>
            </>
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
                      calendar.setDate(e.date)
                      setPanel(null)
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
      )}
    </div>
  )
}
