import { useSyncExternalStore } from 'react'
const small = window.matchMedia('(max-width:1120px)')
function subscribe(listener: () => void) {
  small.addEventListener('change', listener)
  return () => small.removeEventListener('change', listener)
}
export function useNarrow() {
  return useSyncExternalStore(subscribe, () => small.matches)
}
