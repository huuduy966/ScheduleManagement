import {
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointer,
  type RefObject,
} from 'react'
import { parseISO } from 'date-fns'
import { isProblem, message } from '../../services/eventService'
import type { Slot } from '../events/draft'
import type { Calendar } from './useCalendar'
import type { CalendarItem, Segment } from './calendarLayout'
import { changeTime, editMode, gesture, holdMs, saveChange, scrollSpeed, selection } from './drag'

type Preview = {
  slot?: Slot
  item?: CalendarItem
  ghost?: { left: number; top: number; width: number; height: number }
}
type Source = Segment | 'all' | 'slot'

export function useEventDrag(
  panel: RefObject<HTMLElement | null>,
  calendar: Calendar,
  create: (slot: Slot) => void,
  finish: (notice: string, status?: number) => void,
) {
  const [preview, setPreview] = useState<Preview>()
  const floating = useRef<HTMLDivElement>(null)
  const dropped = useRef<number>(undefined)
  const cancel = useRef<() => void>(undefined)
  const blockClick = useRef(false)
  const saving = useRef(false)
  useLayoutEffect(
    () => () => cancel.current?.(),
    [calendar.view, calendar.date, calendar.hidden, calendar.user],
  )
  // Chỉ chạy hiệu ứng đặt thẻ khi danh sách đã được nạp lại sau PUT.
  useLayoutEffect(() => {
    if (calendar.loading || !dropped.current) return
    const cards = panel.current?.querySelectorAll<HTMLElement>(
      '[data-id="' + dropped.current + '"]',
    )
    dropped.current = undefined
    cards?.forEach((card) => {
      card.dataset.dropped = ''
      card.addEventListener('animationend', () => delete card.dataset.dropped, { once: true })
    })
  }, [calendar.loading, calendar.visible, panel])

  async function save(item: CalendarItem) {
    if (saving.current || !calendar.canEdit(item)) return
    saving.current = true
    try {
      await saveChange(item.maNhom == null ? calendar.personal : calendar.groups, item)
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        dropped.current = item.maSuKien
      finish('Đã cập nhật giờ sự kiện.')
    } catch (error) {
      if (isProblem(error)) finish(message(error), error.status)
      else finish('Chưa rõ kết quả cập nhật. Hãy kiểm tra lại lịch.')
    } finally {
      saving.current = false
    }
  }

  function begin(e: ReactPointer<HTMLElement>, source: Source) {
    if (!e.isPrimary || e.button !== 0 || cancel.current || saving.current) return
    const el = e.currentTarget
    const root = panel.current!
    const whole = source === 'all'
    const segment = typeof source === 'object' ? source : null
    if (segment && !calendar.canEdit(segment.event)) return
    if (whole && e.target !== el) return
    const column = el.closest<HTMLElement>('[data-date]')!
    const day = column.dataset.date!
    const columns = Array.from(column.parentElement!.querySelectorAll<HTMLElement>('[data-date]'))
    const touch = e.pointerType === 'touch'
    const id = e.pointerId
    const startX = e.clientX,
      startY = e.clientY
    const rect = el.getBoundingClientRect()
    const anchor = minuteAt(startY)
    const mode = segment ? editMode(segment, startY - rect.top, rect.height, touch) : 'move'
    const allDay = root.querySelector('[data-all-day]')!

    let x = startX,
      y = startY,
      active = false,
      frame = 0,
      timer = 0
    const controller = new AbortController()
    const { signal } = controller
    let previous: Preview | undefined
    // Đọc lại vị trí cột khi cuộn. Chiều cao cả ngày luôn bằng 24 hàng giờ.
    function minuteAt(clientY: number) {
      const r = column.getBoundingClientRect()
      return Math.max(0, Math.min(1440, ((clientY - r.top) * 1440) / r.height))
    }
    function destination(): Preview | undefined {
      const area = root.getBoundingClientRect()
      const header = allDay.getBoundingClientRect()
      if (x < area.left || x >= area.right || y >= area.bottom) return
      if (whole ? y < header.top || y >= header.bottom : y < header.bottom) return
      const target = columns.find((col) => {
        const r = col.getBoundingClientRect()
        return x >= r.left && x < r.right
      })?.dataset.date
      if (!target) return
      if (whole) {
        const [first, lastDay] = [day, target].sort()
        return { slot: { date: parseISO(first), start: 540, lastDay } }
      }
      const minute = minuteAt(y)
      if (!segment) return { slot: { date: parseISO(day), ...selection(anchor, minute) } }
      const item =
        mode !== 'move' && Math.abs(minute - anchor) < 1
          ? segment.event
          : changeTime(segment.event, mode, day, anchor, target, minute)
      if (!item) return
      const ghost =
        mode === 'move'
          ? {
              left: rect.left + x - startX,
              top: rect.top + y - startY - 3,
              width: Math.max(116, rect.width),
              height: Math.max(32, rect.height),
            }
          : undefined
      return { item, ghost }
    }
    // Giữa hai nấc 15 phút, chỉ dịch thẻ nổi, không vẽ lại toàn bộ lưới.
    function paint(next: Preview | undefined) {
      const card = floating.current
      if (
        card &&
        next?.ghost &&
        previous?.item &&
        previous.item.gioBatDau === next.item?.gioBatDau
      ) {
        card.style.left = next.ghost.left + 'px'
        card.style.top = next.ghost.top + 'px'
        return
      }
      previous = next
      setPreview(next)
    }
    function draw() {
      const area = root.getBoundingClientRect()
      const top = allDay.getBoundingClientRect().bottom
      const dx = scrollSpeed(area.right - x, 24) - scrollSpeed(x - area.left, 24)
      const dy = whole ? 0 : scrollSpeed(area.bottom - y) - scrollSpeed(y - top)
      const { scrollLeft, scrollTop } = root
      if (x >= area.left && x < area.right && y >= area.top && y < area.bottom && (dx || dy))
        root.scrollBy(dx, dy)
      paint(destination())
      frame =
        root.scrollLeft !== scrollLeft || root.scrollTop !== scrollTop
          ? requestAnimationFrame(draw)
          : 0
    }
    function activate() {
      active = true
      blockClick.current = true
      el.setPointerCapture(id)
      root.dataset.drag = segment ? mode : 'create'
      draw()
    }
    function move(event: PointerEvent) {
      if (event.pointerId !== id) return
      x = event.clientX
      y = event.clientY
      if (!active) {
        const action = gesture(x - startX, y - startY, touch)
        if (action === 'swipe') {
          blockClick.current = true
          stop()
        } else if (action === 'drag') activate()
      } else if (!frame) frame = requestAnimationFrame(draw)
    }
    function stop() {
      controller.abort()
      cancel.current = undefined
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      if (el.hasPointerCapture(id)) el.releasePointerCapture(id)
      delete root.dataset.drag
      setPreview(undefined)
    }
    function abort() {
      blockClick.current = true
      stop()
    }
    function release(event: PointerEvent) {
      if (event.pointerId !== id) return
      x = event.clientX
      y = event.clientY
      const drop = active ? destination() : undefined
      stop()
      if (drop?.slot) create(drop.slot)
      if (drop?.item && drop.item !== segment?.event) void save(drop.item)
    }
    function lost(event: PointerEvent) {
      if (event.pointerId === id) abort()
    }
    cancel.current = abort
    if (touch) timer = window.setTimeout(activate, holdMs)
    // Trước khi nhấn giữ đủ lâu, trình duyệt vẫn xử lý vuốt để cuộn.
    root.addEventListener(
      'touchmove',
      (event) => {
        if (active && event.cancelable) event.preventDefault()
      },
      { signal, passive: false },
    )
    window.addEventListener('pointermove', move, { signal })
    window.addEventListener('pointerup', release, { signal })
    window.addEventListener('pointercancel', lost, { signal })
    el.addEventListener('lostpointercapture', lost, { signal })
    root.addEventListener(
      'scroll',
      () => {
        if (active && !frame) frame = requestAnimationFrame(draw)
      },
      { signal },
    )
    window.addEventListener('blur', abort, { signal })
    window.addEventListener('resize', abort, { signal })
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') abort()
      },
      { signal },
    )
  }
  const handlers = {
    onPointerDownCapture: (e: ReactPointer) => {
      if (!e.isPrimary) {
        cancel.current?.()
        return
      }
      blockClick.current = false
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (blockClick.current && e.detail > 0) {
        e.preventDefault()
        e.stopPropagation()
      }
    },
  }
  return { begin, preview, handlers, floating }
}
