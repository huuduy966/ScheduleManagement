import { useLayoutEffect, useRef } from 'react'
import { isSameMonth, isSameWeek } from 'date-fns'
import { dayKey, type View } from './calendarDates'
import { reducedMotion, timing } from '../../styles/motion'
import css from './flight.module.css'

export function transitionName(from: View, to: View) {
  if (from === to) return 'period'
  if (from === 'Tháng' || to === 'Tháng')
    return from === 'Ngày' || to === 'Ngày' ? 'day-month' : 'week-month'
  return 'day-week'
}

export const segmentKey = (id: string, day: string) => id + ':' + day
const nodes = (root: HTMLElement, selector: string) =>
  Array.from(root.querySelectorAll<HTMLElement>(selector))

// Chỉ lưu tọa độ. Nội dung hiển thị luôn lấy từ danh sách mới có quyền xem.
function measure(stage: HTMLElement) {
  const bounds = stage.getBoundingClientRect()
  const positions = new Map<string, DOMRect>()
  const elements = new Map<string, HTMLElement>()
  for (const el of nodes(stage, '[data-id], [data-heading]')) {
    const day = el.dataset.heading ?? el.closest<HTMLElement>('[data-date]')!.dataset.date!
    const key = segmentKey(el.dataset.id ?? 'date', day)
    const rect = el.getBoundingClientRect()
    if (
      rect.bottom <= bounds.top ||
      rect.top >= bounds.bottom ||
      rect.right <= bounds.left ||
      rect.left >= bounds.right
    )
      continue
    positions.set(key, rect)
    elements.set(key, el)
  }
  // Nếu đảo chiều, bắt đầu ngay tại vị trí đang thấy.
  for (const el of nodes(stage, '[data-flight]'))
    positions.set(el.dataset.flight!, el.getBoundingClientRect())
  const bands = new Map(
    nodes(stage, '[data-column]').map((el) => [el.dataset.date!, el.getBoundingClientRect()]),
  )
  return { bounds, positions, elements, bands }
}
type Snapshot = Pick<ReturnType<typeof measure>, 'positions' | 'bands'> & { date: Date; view: View }

function play(stage: HTMLElement, from: Snapshot, date: Date, view: View) {
  const name = transitionName(from.view, view)
  const options = timing(name)
  if (!options.duration) return
  const direction = Math.sign(date.getTime() - from.date.getTime())
  const next = measure(stage)
  const layer = document.createElement('div')
  layer.className = css.layer
  layer.dataset.motion = name
  layer.dataset.direction = String(direction)
  layer.inert = true
  layer.setAttribute('aria-hidden', 'true')
  stage.append(layer)
  const animations: Animation[] = []
  function animate(el: HTMLElement, frames: Keyframe[]) {
    const animation = el.animate(frames, { ...options, id: 'calendar' })
    animations.push(animation)
    return animation
  }
  function box(rect: DOMRect) {
    const x = rect.left - next.bounds.left,
      y = rect.top - next.bounds.top
    return {
      transform: 'translate3d(' + x + 'px,' + y + 'px,0)',
      width: rect.width + 'px',
      height: rect.height + 'px',
    }
  }
  const panel = stage.querySelector<HTMLElement>('section')!
  const scrollTop = panel.scrollTop,
    scrollLeft = panel.scrollLeft
  const anchor = dayKey(date)
  const oldBand = from.bands.get(anchor),
    newBand = next.bands.get(anchor)
  if (name === 'period') {
    animate(panel, [
      { opacity: 0.42, transform: 'translateX(' + direction * 44 + 'px)' },
      { opacity: 1, transform: 'none' },
    ])
  } else {
    if (oldBand && newBand) {
      const band = document.createElement('div')
      band.className = css.band
      layer.append(band)
      animate(band, [
        { ...box(oldBand), opacity: 1 },
        { ...box(newBand), opacity: 0 },
      ])
    }
    for (const column of nodes(panel, '[data-column]')) {
      const day = column.dataset.date!
      const side = day < anchor ? -1 : 1
      const offset =
        view === 'Tháng' ? 'translateY(' + -side * 32 + 'px)' : 'translateX(' + -side * 54 + 'px)'
      if (day === anchor && name === 'day-week' && oldBand && newBand) {
        const dx = oldBand.left - newBand.left
        const scale = oldBand.width / newBand.width
        animate(column, [
          { transformOrigin: 'left', transform: 'translateX(' + dx + 'px) scaleX(' + scale + ')' },
          { transformOrigin: 'left', transform: 'none' },
        ])
      } else
        animate(column, [
          { opacity: 0.16, transform: day === anchor ? 'none' : offset },
          { opacity: 1, transform: 'none' },
        ])
    }
    for (const [key, el] of next.elements) {
      const a = from.positions.get(key),
        b = next.positions.get(key)!
      if (!a) {
        animate(el, [{ opacity: 0 }, { opacity: 0, offset: 0.24 }, { opacity: 1 }])
        continue
      }
      const card = document.createElement('div')
      card.dataset.flight = key
      card.className = el.dataset.id ? css.card : css.date
      if (el.dataset.color) card.dataset.color = el.dataset.color
      card.textContent = el.querySelector('strong')?.textContent ?? el.textContent
      if (key === 'date:' + anchor) card.classList.add(css.selected)
      const time = el.querySelector('span')?.textContent
      if (time && b.height > 43) {
        const label = document.createElement('small')
        label.textContent = time
        card.append(label)
      }
      layer.append(card)
      animate(card, [box(a), box(b)])
      animate(card, [{ opacity: 1 }, { opacity: 1, offset: 0.72 }, { opacity: 0 }])
      animate(el, [{ opacity: 0 }, { opacity: 0, offset: 0.72 }, { opacity: 1 }])
    }
  }

  // Vùng tương tác thật luôn ở đích. Hủy toàn bộ hiệu ứng cùng một lúc.
  const media = reducedMotion()
  const listeners = new AbortController()
  const { signal } = listeners
  function stop() {
    listeners.abort()
    for (const animation of animations) animation.cancel()
    animations.length = 0
    layer.replaceChildren()
    layer.remove()
  }
  media.addEventListener('change', stop, { signal })
  window.addEventListener('resize', stop, { signal })
  stage.addEventListener('pointerdown', stop, { signal, capture: true })
  panel.addEventListener(
    'scroll',
    () => {
      if (scrollTop !== panel.scrollTop || scrollLeft !== panel.scrollLeft) stop()
    },
    { signal },
  )
  animate(layer, [{ opacity: 1 }, { opacity: 1 }]).onfinish = stop
  return stop
}

export function useCalendarMotion(
  date: Date,
  view: View,
  ready: boolean,
  hidden: readonly (number | null)[],
) {
  const stage = useRef<HTMLDivElement>(null)
  const source = useRef<Snapshot>(undefined)
  const stop = useRef<(() => void) | undefined>(undefined)
  function capture() {
    const root = stage.current
    source.current = undefined
    if (!root || !root.animate || reducedMotion().matches) return
    const { positions, bands } = measure(root)
    source.current = { date, view, positions, bands }
    stop.current?.()
  }
  useLayoutEffect(() => {
    const from = source.current
    if (!from || !ready || !stage.current) return
    source.current = undefined
    if (reducedMotion().matches) return
    if (view === from.view) {
      if (view === 'Tuần' && isSameWeek(date, from.date, { weekStartsOn: 1 })) return
      if (view === 'Tháng' && isSameMonth(date, from.date)) return
    }
    stop.current = play(stage.current, from, date, view)
    return () => stop.current?.()
  }, [date, view, ready, hidden])
  return { stage, capture }
}
