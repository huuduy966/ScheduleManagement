// CSS là nơi duy nhất khai báo thời lượng, kể cả cho Web Animations.
export function milliseconds(value: string) {
  const raw = value.trim()
  return (parseFloat(raw) || 0) * (raw.endsWith('ms') ? 1 : 1000)
}

export function timing(name: string, curve = 'calendar') {
  const css = getComputedStyle(document.documentElement)
  return {
    duration: milliseconds(css.getPropertyValue('--duration-' + name)),
    easing: css.getPropertyValue('--ease-' + curve).trim() || 'ease-out',
  }
}

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)')

export function eclipseCircle(button: DOMRect, width: number, height: number) {
  const x = button.left + button.width / 2
  const y = button.top + button.height / 2
  return { x, y, radius: Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) }
}
