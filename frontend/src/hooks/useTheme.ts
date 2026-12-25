import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { eclipseCircle, reducedMotion, timing } from '../styles/motion'
export function useTheme() {
  const root = document.documentElement
  const [theme, setTheme] = useState(root.dataset.theme === 'dark' ? 'dark' : 'light')
  const stop = useRef<() => void>(undefined)
  useEffect(() => () => stop.current?.(), [])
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
    stop.current?.()
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark'
    if (!event || !document.startViewTransition || reducedMotion().matches) return apply(next)
    const { x, y, radius } = eclipseCircle(
      event.currentTarget.getBoundingClientRect(),
      innerWidth,
      innerHeight,
    )
    const media = reducedMotion()
    const options = timing('theme', 'eclipse')
    if (!options.duration) return apply(next)
    let transition: ViewTransition
    let reveal: Animation | undefined
    function finish() {
      if (stop.current !== finish) return
      stop.current = undefined
      media.removeEventListener('change', finish)
      delete root.dataset.eclipse
      reveal?.cancel()
      transition?.skipTransition()
      if (root.dataset.theme !== next) apply(next)
    }
    stop.current = finish
    root.dataset.eclipse = ''
    media.addEventListener('change', finish)
    try {
      transition = document.startViewTransition(() => {
        if (stop.current === finish) flushSync(() => apply(next))
      })
      transition.ready
        .then(() => {
          if (stop.current !== finish) return
          const circle = (r: number) => 'circle(' + r + 'px at ' + x + 'px ' + y + 'px)'
          reveal = root.animate(
            { clipPath: [circle(0), circle(radius)] },
            {
              ...options,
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
