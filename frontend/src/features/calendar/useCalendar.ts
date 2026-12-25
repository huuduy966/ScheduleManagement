import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfWeek,
  format,
  isSameDay,
  parseISO,
  startOfWeek,
} from 'date-fns'
import { type CalendarId } from '../../mocks/fixtures'
import type { MockCalendar } from '../../mocks/eventService'
import { dayKey, localParts, visibleRange, type View } from './calendarDates'
import { useTimeChange } from './useTimeChange'
import { useCalendarMotion } from './calendarMotion'
import { project, type CalendarItem } from './calendarLayout'
import { isProblem, message } from '../../services/eventService'
export { clock, timeLabel, monthDays, views } from './calendarDates'
export const weekday = (date: Date) => (date.getDay() ? 'Thứ ' + (date.getDay() + 1) : 'CN')
export const monthTitle = (day: Date) => format(day, "'Tháng' M, yyyy")
const monday = { weekStartsOn: 1 } as const

export function useCalendar(db: MockCalendar, user: number) {
  const [instant, setInstant] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setInstant(new Date()), 15000)
    return () => clearInterval(timer)
  }, [])
  const local = localParts(instant)
  const today = parseISO(local.day)
  const now = local.minutes
  const [date, updateDate] = useState(today)
  const [view, updateView] = useState<View>(() =>
    matchMedia('(max-width:719px)').matches ? 'Ngày' : 'Tuần',
  )
  const [hidden, setHidden] = useState<CalendarId[]>([])
  const [revision, setRevision] = useState(0)
  const reload = useCallback(() => setRevision((n) => n + 1), [])
  const personal = useMemo(() => db.personal(user), [db, user])
  const groups = useMemo(() => db.groups(user), [db, user])
  const range = visibleRange(view, date)
  const key = [user, range.from, range.to, revision].join('/')
  const [result, setResult] = useState<{ key: string; items: CalendarItem[]; error?: string }>()
  const { from, to } = range
  useEffect(() => {
    let active = true
    Promise.all([personal.list({ from, to }), groups.list({ from, to })])
      .then((lists) => {
        if (!active) return
        const items = lists
          .flat()
          .map((e) => project(e))
          .sort((a, b) => a.from.localeCompare(b.from) || a.start - b.start)
        setResult({ key, items })
      })
      .catch((error) => {
        if (active)
          setResult({
            key,
            items: [],
            error: isProblem(error)
              ? error.status === 422
                ? 'Kỳ xem không hợp lệ.'
                : message(error)
              : 'Mất kết nối. Không tải được lịch.',
          })
      })
    return () => {
      active = false
    }
  }, [from, to, key, personal, groups])
  const ready = result?.key === key
  const { stage, capture } = useCalendarMotion(date, view, ready && !result.error, hidden)
  function setDate(next: Date) {
    if (isSameDay(date, next)) return
    capture()
    updateDate(next)
  }
  function setView(next: View) {
    if (view === next) return
    capture()
    updateView(next)
  }
  const visible = ready ? result.items.filter((e) => !hidden.includes(e.maNhom)) : []
  const next = visible.find(
    (item) => !item.allDay && isSameDay(item.date, today) && item.start > now,
  )
  const week = eachDayOfInterval({ start: startOfWeek(date, monday), end: endOfWeek(date, monday) })
  const period =
    view === 'Ngày'
      ? weekday(date) + ', ngày ' + format(date, 'dd/MM')
      : view === 'Tháng'
        ? 'Năm ' + date.getFullYear()
        : format(week[0], week[0].getMonth() === week[6].getMonth() ? 'd' : 'd/M') +
          ' – ' +
          format(week[6], "d 'tháng' M")
  function step(delta: number) {
    setDate(
      view === 'Tháng' ? addMonths(date, delta) : addDays(date, delta * (view === 'Tuần' ? 7 : 1)),
    )
  }
  function toggle(id: CalendarId) {
    setHidden((last) => (last.includes(id) ? last.filter((v) => v !== id) : [...last, id]))
  }
  function canEdit(item: CalendarItem) {
    return item.maNhom == null ? item.maNguoiTao === user : db.canManage(user, item.maNhom)
  }
  const change = useTimeChange({
    scope: JSON.stringify([user, view, dayKey(date), hidden]),
    personal,
    groups,
    canEdit,
    reload,
    ready: ready && !result.error,
    visible,
  })
  const { clear } = change
  const refresh = useCallback(() => {
    clear()
    reload()
  }, [clear, reload])

  return {
    stage,
    change,
    canEdit,
    date,
    setDate,
    view,
    setView,
    hidden,
    toggle,
    visible,
    next,
    week,
    period,
    step,
    now,
    today,
    refresh,
    loading: !ready,
    error: ready ? result.error : undefined,
    personal,
    groups,
    user,
    db,
  }
}
export type Calendar = ReturnType<typeof useCalendar>
