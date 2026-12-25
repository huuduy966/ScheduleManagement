import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { eclipseCircle, reducedMotion, timing } from '../styles/motion'

const THEME_CAPTURE_TIMEOUT = 90

export function useTheme() {
  const root = document.documentElement
  const [theme, setTheme] = useState(root.dataset.theme === 'dark' ? 'dark' : 'light')
  const pending = useRef<{ target: string; cancel: () => boolean; finish: () => void }>(undefined)
  const lastToggle = useRef(-Infinity)
  useEffect(() => () => pending.current?.finish(), [])
  function apply(next: string) {
    root.dataset.theme = next
    root.style.colorScheme = next
    setTheme(next)
    try {
      localStorage.setItem('astral.theme', next)
    } catch {
      /* Phiên riêng tư vẫn đổi màu được. */
    }
  }
  function toggleTheme(event?: MouseEvent<HTMLButtonElement>) {
    const previous = pending.current
    const next = (previous?.target ?? root.dataset.theme) === 'dark' ? 'light' : 'dark'
    const now = performance.now()
    const sinceLastToggle = now - lastToggle.current
    lastToggle.current = now
    if (previous) {
      previous.cancel()
      return apply(next)
    }

    if (!event || !document.startViewTransition) return apply(next)
    const media = reducedMotion()
    if (media.matches) return apply(next)
    const options = timing('theme', 'eclipse')
    if (!options.duration || sinceLastToggle < options.duration) return apply(next)
    const { x, y, radius } = eclipseCircle(
      event.currentTarget.getBoundingClientRect(),
      innerWidth,
      innerHeight,
    )
    let transition: ViewTransition
    let reveal: Animation | undefined
    let captureTimer: number | undefined
    function cancel() {
      if (pending.current?.cancel !== cancel) return false
      pending.current = undefined
      window.clearTimeout(captureTimer)
      media.removeEventListener('change', finish)
      delete root.dataset.eclipse
      reveal?.cancel()
      transition?.skipTransition()
      return true
    }
    function finish() {
      if (cancel() && root.dataset.theme !== next) apply(next)
    }
    pending.current = { target: next, cancel, finish }
    root.dataset.eclipse = ''
    media.addEventListener('change', finish)
    try {
      transition = document.startViewTransition(() => {
        if (pending.current?.cancel === cancel) flushSync(() => apply(next))
      })
      captureTimer = window.setTimeout(finish, THEME_CAPTURE_TIMEOUT)
      transition.ready
        .then(() => {
          if (pending.current?.cancel !== cancel) return
          window.clearTimeout(captureTimer)
          const circle = (r: number) => 'circle(' + r + 'px at ' + x + 'px ' + y + 'px)'
          reveal = root.animate(
            [
              { clipPath: circle(radius * 0.2), opacity: 0.35 },
              { clipPath: circle(radius), opacity: 1 },
            ],
            {
              ...options,
              fill: 'both',
              id: 'eclipse',
              pseudoElement: '::view-transition-new(root)',
            },
          )
        })
        .catch(finish)
      transition.finished.then(finish, finish)
    } catch {
      finish()
    }
  }
  return { theme, toggleTheme }
}
