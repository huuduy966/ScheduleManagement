import { useCalendarShortcuts } from '../features/calendar/useCalendarShortcuts'
import { ShortcutHelp } from '../features/calendar/ShortcutHelp'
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
import { useSession } from '../features/auth/SessionProvider'
import { useNavigate } from 'react-router'
import { QuickCreate } from '../features/events/EventForm'
import { EventDetails } from '../features/events/EventDetails'
import type { Slot } from '../features/events/draft'
import '../features/calendar/colors.css'
import css from './calendar.module.css'

function initialSidebar() {
  try {
    return localStorage.getItem('astral.sidebar') !== 'closed'
  } catch {
    return true
  }
}

export default function CalendarPage() {
  const { id: user } = useSession()
  return <Session key={user} user={user} />
}

function Session({ user }: { user: number }) {
  const { mode, client, groups, refreshGroups, switchUser, logout } = useSession()
  const handleExpired = useCallback(() => {
    if (mode === 'api') logout('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
  }, [mode, logout])
  const calendar = useCalendar(client.mockDb ?? null, user, {
    client,
    groupList: groups,
    refreshGroups,
    onExpired: handleExpired,
  })
  const navigate = useNavigate()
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
    if (change.expired && mode === 'api') handleExpired()
  }, [change.expired, mode, handleExpired])
  const [help, setHelp] = useState(false)
  function search() {
    setQuery('')
    show('Tìm kiếm')
  }
  useCalendarShortcuts({
    calendar,
    drawer,
    blocked: !!panel || help || expired || change.expired,
    toggle,
    search,
    create: () => show('Tạo mới'),
    help: () => setHelp(true),
  })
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
      if (status === 401) {
        if (mode === 'api') handleExpired()
        else setExpired(true)
      } else refresh()
    },
    [mode, handleExpired, refresh],
  )
  function show(panel: CalendarItem | string) {
    if (panel === 'Nhóm của tôi' || panel === 'Thêm lịch') return navigate('/groups')
    if (panel === 'Ghi chú') return navigate('/notes')
    if (panel === 'Đồng bộ') return navigate('/sync')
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
          search={search}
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
      {help && <ShortcutHelp close={() => setHelp(false)} />}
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
              <>
                <Button onClick={() => navigate('/profile')}>Hồ sơ</Button>
                <Button onClick={() => setHelp(true)}>
                  Phím tắt <kbd>?</kbd>
                </Button>
                {mode === 'mock' && (
                  <SampleSettings
                    calendar={calendar}
                    apply={(id) => {
                      close()
                      closeDrawer()
                      calendar.refresh()
                      switchUser(id)
                    }}
                  />
                )}
                <Button onClick={() => logout()}>Đăng xuất</Button>
              </>
            ) : panel === 'Tìm kiếm' ? (
              <>
                <Input
                  data-initial
                  label={
                    mode === 'api'
                      ? 'Tìm trong các lịch đang bật'
                      : 'Tìm trong các lịch mẫu đang bật'
                  }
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
            ) : null}
          </Dialog>
        )
      )}
    </div>
  )
}
