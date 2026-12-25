import { reducedMotion, timing } from '../../styles/motion'

// Ưu tiên cạnh trống của thẻ. Trên màn hẹp, giữ hộp thoại ở giữa.
export function followAnchor(dialog: HTMLDialogElement, anchor: Element | null) {
  if (!anchor?.closest('[data-grid-stage]') || !window.ResizeObserver) return
  function place() {
    const width = dialog.offsetWidth,
      height = dialog.offsetHeight
    const rect = anchor!.getBoundingClientRect()
    const gap = 12
    const right = rect.right + gap,
      left = rect.left - gap - width
    if (innerWidth <= 700 || (right + width > innerWidth - gap && left < gap)) {
      dialog.style.cssText = ''
      return
    }
    const onRight = right + width <= innerWidth - gap
    const x = Math.max(gap, Math.min(onRight ? right : left, innerWidth - width - gap))
    const center = rect.top + rect.height / 2
    const top = Math.max(gap, Math.min(center - height / 2, innerHeight - height - gap))
    dialog.style.margin = '0'
    dialog.style.left = x + 'px'
    dialog.style.top = top + 'px'
    dialog.style.transformOrigin =
      (onRight ? 'left ' : 'right ') + Math.max(0, Math.min(height, center - top)) + 'px'
  }
  place()
  const observer = new ResizeObserver(place)
  observer.observe(dialog)
  window.addEventListener('resize', place)
  return () => {
    observer.disconnect()
    window.removeEventListener('resize', place)
  }
}

export function closeDetail(dialog: HTMLDialogElement, close: () => void) {
  if (dialog.dataset.closing) return
  const media = reducedMotion()
  if (media.matches || !dialog.animate) return close()
  dialog.dataset.closing = ''
  const exit = dialog.animate(
    [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: 'scale(.93)' },
    ],
    { ...timing('close'), fill: 'forwards' },
  )
  const finish = () => exit.finish()
  media.addEventListener('change', finish, { once: true })
  exit.finished
    .then(
      () => {
        if (dialog.open) close()
      },
      () => {},
    )
    .finally(() => media.removeEventListener('change', finish))
}
