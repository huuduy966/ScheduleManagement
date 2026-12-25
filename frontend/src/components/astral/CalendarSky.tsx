import { useLayoutEffect, useRef } from 'react'
import { reducedMotion, timing } from '../../styles/motion'
import css from './calendarSky.module.css'

// Tọa độ theo phần trăm để quỹ đạo đi qua tâm cột khi đổi độ rộng.
const heightAt = (x: number) =>
  85 + 5 * Math.cos((x / 100 - 0.43) * Math.PI * 2.9) - 20 * (x / 50 - 1) ** 8
const point = (x: number) => ({ left: x + '%', top: heightAt(x) + '%' })
const track = Array.from(
  { length: 101 },
  (_, x) => (x ? 'L' : 'M') + x + ' ' + heightAt(x).toFixed(2),
).join(' ')

export function OrbitLine({ index, days }: { index: number; days: number }) {
  const dot = useRef<HTMLSpanElement>(null)
  const previous = useRef(0)
  const target = ((index + 0.5) * 100) / days
  useLayoutEffect(() => {
    const start = previous.current
    previous.current = target
    const media = reducedMotion()
    if (media.matches || !dot.current?.animate || start === target) return
    const frames = Array.from({ length: 32 }, (_, i) => point(start + ((target - start) * i) / 31))
    const animation = dot.current.animate(frames, timing(start ? 'day-week' : 'orbit'))
    const stop = () => animation.cancel()
    media.addEventListener('change', stop)
    return () => {
      stop()
      media.removeEventListener('change', stop)
    }
  }, [target])
  return (
    <div data-orbit="" className={css.orbit} aria-hidden>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d={track} vectorEffect="non-scaling-stroke" pathLength="1" />
      </svg>
      {[6, 17, 29, 49, 67, 87].map((x) => (
        <b key={x} style={point(x)} />
      ))}
      <span ref={dot} style={point(target)} />
    </div>
  )
}

const star = 'M0 -8 Q1 -1 7 0 Q1 1 0 8 Q-1 1 -7 0 Q-1 -1 0 -8'
export function TimeComet({ tail }: { tail: boolean }) {
  return (
    <div data-comet="" className={css.comet} data-tail={tail} aria-hidden>
      <svg viewBox="-9 -9 18 18">
        <path d={star} fill="currentColor" />
        <circle r="1.4" fill="var(--bg-calendar)" />
      </svg>
    </div>
  )
}

export function UpcomingArc() {
  return (
    <svg data-arc="" className={css.arc} aria-hidden viewBox="0 0 64 55">
      <path d="M12 59 C28 40 58 37 56 -11" />
      <path d="M25 58 Q61 34 62 12" />
      <path className={css.spark} d={star} />
    </svg>
  )
}
