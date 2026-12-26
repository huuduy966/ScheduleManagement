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
import { isProblem, message, type EventService } from '../../services/eventService'
import type { AppClient } from '../../services'
import type { GroupDto, GroupMemberDto } from '../../types/group'
import type { ViewerRequest } from '../../types/event'
export { clock, timeLabel, monthDays, views } from './calendarDates'
export const weekday = (date: Date) => (date.getDay() ? 'Thứ ' + (date.getDay() + 1) : 'CN')
export const monthTitle = (day: Date) => format(day, "'Tháng' M, yyyy")
const monday = { weekStartsOn: 1 } as const
const EMPTY_GROUPS: GroupDto[] = []

export type CalendarPosition = { date: Date; view: View; hidden: CalendarId[] }

export type LiveCalendarOptions = {
  instant?: Date
  initial?: CalendarPosition
  client?: AppClient
  groupList?: GroupDto[]
  refreshGroups?: () => Promise<GroupDto[]>
  onExpired?: () => void
  onRevoked?: () => void
}

export function useCalendar(
  db: MockCalendar | null,
  user: number,
  options: LiveCalendarOptions = {},
) {
  const client = options.client
  const mode: 'mock' | 'api' = client?.mode === 'api' ? 'api' : 'mock'
  const groupList = options.groupList ?? EMPTY_GROUPS
  const refreshGroups = options.refreshGroups
  const onExpired = options.onExpired

  const local = localParts(options.instant ?? new Date())
  const { initial } = options
  const today = parseISO(local.day)
  const now = local.minutes
  const [date, updateDate] = useState(initial?.date ?? today)
  const [view, updateView] = useState<View>(
    () => initial?.view ?? (matchMedia('(max-width:719px)').matches ? 'Ngày' : 'Tuần'),
  )
  const [hidden, setHidden] = useState<CalendarId[]>(initial?.hidden ?? [])
  const [revision, setRevision] = useState(0)
  const reload = useCallback(() => setRevision((n) => n + 1), [])

  const personal = useMemo<EventService>(() => {
    if (mode === 'api' && client) return client.events
    return db!.personal(user)
  }, [mode, client, db, user])

  const groups = useMemo<EventService>(() => {
    if (mode === 'api' && client) return client.events
    return db!.groups(user)
  }, [mode, client, db, user])

  const groupIdsKey = useMemo(
    () =>
      mode === 'api'
        ? groupList
            .map((g) => `${g.maNhom}:${g.moLichChung ? 1 : 0}:${g.laTruongNhom ? 1 : 0}`)
            .join(',')
        : '',
    [mode, groupList],
  )

  const range = visibleRange(view, date)
  const key = [user, range.from, range.to, revision, groupIdsKey].join('/')
  const [result, setResult] = useState<{ key: string; items: CalendarItem[]; error?: string }>()
  const { from, to } = range

  useEffect(() => {
    let active = true
    async function load() {
      if (mode === 'api' && client) {
        const personalEvents = await client.events.list({ from, to })
        const groupResults = await Promise.allSettled(
          groupList.map((g) => client.events.list({ from, to }, g.maNhom)),
        )
        if (!active) return
        const items: CalendarItem[] = personalEvents.map((e) => project(e))
        let needGroupRefresh = false
        for (const res of groupResults) {
          if (res.status === 'fulfilled') {
            items.push(...res.value.map((e) => project(e)))
          } else if (isProblem(res.reason) && res.reason.status === 401) {
            onExpired?.()
            return
          } else if (isProblem(res.reason) && (res.reason.status === 403 || res.reason.status === 404)) {
            needGroupRefresh = true
          } else {
            throw res.reason
          }
        }
        if (needGroupRefresh) refreshGroups?.().catch(() => {})
        items.sort((a, b) => a.from.localeCompare(b.from) || a.start - b.start)
        setResult({ key, items })
        return
      }
      const lists = await Promise.all([personal.list({ from, to }), groups.list({ from, to })])
      if (!active) return
      const items = lists
        .flat()
        .map((e) => project(e))
        .sort((a, b) => a.from.localeCompare(b.from) || a.start - b.start)
      setResult({ key, items })
    }

    load().catch((error) => {
      if (!active) return
      if (isProblem(error) && error.status === 401 && mode === 'api') {
        onExpired?.()
      }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, key, mode, client, personal, groups])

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

  const calendars = useMemo(() => {
    if (mode === 'api') {
      return [
        { maNhom: null as number | null, name: 'Cá nhân' },
        ...groupList.map((g) => ({ maNhom: g.maNhom as number | null, name: g.tenNhom })),
      ]
    }
    return db!.calendars(user)
  }, [mode, groupList, db, user])

  const calendarName = useCallback(
    (maNhom: number | null) => calendars.find((g) => g.maNhom === maNhom)?.name ?? '',
    [calendars],
  )

  const canManage = useCallback(
    (maNhom: number) => {
      if (mode === 'api') return groupList.some((g) => g.maNhom === maNhom && g.laTruongNhom)
      return db!.canManage(user, maNhom)
    },
    [mode, groupList, db, user],
  )

  const canShowInSidebar = useCallback(
    (maNhom: number | null) => {
      if (maNhom === null) return true
      if (mode === 'api') return groupList.some((g) => g.maNhom === maNhom)
      return db!.canManage(user, maNhom) || db!.member(user, maNhom)
    },
    [mode, groupList, db, user],
  )

  const canEdit = useCallback(
    (item: CalendarItem) => (item.maNhom == null ? item.maNguoiTao === user : canManage(item.maNhom)),
    [user, canManage],
  )

  const listMembers = useCallback(
    async (maNhom: number): Promise<GroupMemberDto[]> => {
      if (client) return client.groups.listMembers(maNhom)
      return db!.teams.members(user, maNhom).map((maND) => ({
        maND,
        hoTen: `Thành viên ${maND}`,
        email: `${maND}@example.test`,
        laTruongNhom: false,
        ngayThamGia: '',
      }))
    },
    [client, db, user],
  )

  const setViewers = useCallback(
    async (eventId: number, request: ViewerRequest) => {
      if (mode === 'api' && client) return client.events.setViewers(eventId, request)
      return db!.setViewers(user, eventId, request)
    },
    [mode, client, db, user],
  )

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
    mode,
    stage,
    change,
    canEdit,
    canManage,
    canShowInSidebar,
    calendars,
    calendarName,
    listMembers,
    setViewers,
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
