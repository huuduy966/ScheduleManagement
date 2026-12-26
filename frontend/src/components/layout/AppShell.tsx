import { useCallback, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useOutletContext } from 'react-router'
import { useSidebarMode } from '../../hooks/useSidebarMode'
import { useSidebarShortcut } from '../../features/calendar/useCalendarShortcuts'
import { localParts } from '../../features/calendar/calendarDates'
import type { CalendarPosition } from '../../features/calendar/useCalendar'
import { Modal } from '../ui/Feedback'
import { Sidebar, TabletSidebar } from './Sidebar'
import css from './shell.module.css'

function initialSidebar() {
  try {
    return localStorage.getItem('astral.sidebar') !== 'closed'
  } catch {
    return true
  }
}

function useShellState() {
  const [instant, setInstant] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setInstant(new Date()), 15000)
    return () => clearInterval(timer)
  }, [])
  const [position, remember] = useState<CalendarPosition>()
  const [action, setAction] = useState<HTMLDivElement | null>(null)
  const [tools, setTools] = useState<HTMLDivElement | null>(null)
  const [expanded, setExpanded] = useState(initialSidebar)
  const [drawer, setDrawer] = useState(false)
  const closeDrawer = useCallback(() => setDrawer(false), [])
  const [settings, setSettings] = useState(false)
  const mode = useSidebarMode()
  const narrow = mode !== 'desktop'
  const { pathname } = useLocation()
  useEffect(() => {
    setDrawer(false)
  }, [pathname, narrow])
  useEffect(() => setSettings(false), [pathname])
  function toggle() {
    if (narrow) return setDrawer(!drawer)
    setExpanded(!expanded)
    try {
      localStorage.setItem('astral.sidebar', expanded ? 'closed' : 'open')
    } catch {
      // Trình duyệt có thể chặn lưu tùy chọn.
    }
  }
  useSidebarShortcut(toggle, drawer)
  return {
    instant,
    position,
    remember,
    action,
    tools,
    setAction,
    setTools,
    open: narrow ? drawer : expanded,
    mode,
    narrow,
    expanded,
    drawer,
    closeDrawer,
    focusControl(control: HTMLElement | null) {
      closeDrawer()
      // Đợi dialog trả focus về nút mở thanh bên trước khi chuyển vào nội dung.
      requestAnimationFrame(() => {
        control?.focus({ preventScroll: true })
        control?.scrollIntoView({ block: 'center' })
      })
    },
    toggle,
    settings,
    setSettings,
  }
}

export function useShell() {
  return useOutletContext<ReturnType<typeof useShellState>>()
}

export function AppShell() {
  const shell = useShellState()
  const { narrow, expanded, drawer, closeDrawer } = shell
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  const previous = useRef(pathname)
  useEffect(() => {
    if (previous.current === pathname) return
    previous.current = pathname
    const frame = requestAnimationFrame(() => {
      if (!document.querySelector('dialog[open]'))
        main.current?.querySelector('h1')?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [pathname])
  function openSettings() {
    closeDrawer()
    shell.setSettings(true)
  }
  const sidebar = (
    <Sidebar
      minutes={localParts(shell.instant).minutes}
      actionRef={shell.setAction}
      toolsRef={shell.setTools}
      close={narrow ? closeDrawer : undefined}
      settings={openSettings}
    />
  )
  return (
    <div className={css.layout}>
      {!narrow && (
        <div className={css.rail} inert={!expanded} data-expanded={expanded}>
          {sidebar}
        </div>
      )}
      {shell.mode === 'tablet' &&
        (drawer ? <div className={css.spacer} /> : <TabletSidebar settings={openSettings} />)}
      <main ref={main} className={css.workspace}>
        <Outlet context={shell} />
      </main>
      {narrow && drawer && (
        <Modal label="Thanh bên" className={css.drawer} onClose={closeDrawer}>
          {sidebar}
        </Modal>
      )}
    </div>
  )
}
