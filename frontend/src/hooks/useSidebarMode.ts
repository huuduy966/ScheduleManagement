import { useSyncExternalStore } from 'react'
const small = window.matchMedia('(max-width:1120px)')
const tablet = window.matchMedia('(min-width:768px)')
function subscribe(listener: () => void) {
  small.addEventListener('change', listener)
  tablet.addEventListener('change', listener)
  return () => {
    small.removeEventListener('change', listener)
    tablet.removeEventListener('change', listener)
  }
}
export function useSidebarMode() {
  return useSyncExternalStore(subscribe, () =>
    !small.matches ? 'desktop' : tablet.matches ? 'tablet' : 'mobile',
  )
}
