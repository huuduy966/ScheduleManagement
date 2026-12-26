import { useEffect } from 'react'
import type { Calendar } from './useCalendar'

export function composing(e: KeyboardEvent) {
  return e.isComposing || e.keyCode === 229
}

function ignoreShortcut(e: KeyboardEvent) {
  if (
    e.defaultPrevented ||
    composing(e) ||
    e.repeat ||
    e.altKey ||
    document.querySelector('[data-drag]')
  )
    return true
  const target = e.target
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('input,textarea,select,[role="textbox"]'))
  )
    return true

  return false
}

export function useSidebarShortcut(toggle: () => void, drawer: boolean) {
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (!e.ctrlKey || e.metaKey || e.shiftKey || (e.code !== 'Backslash' && e.key !== '\\'))
        return
      if (ignoreShortcut(e)) return
      const dialogs = document.querySelectorAll('dialog[open]')
      if (dialogs.length && !(drawer && dialogs.length === 1)) return
      e.preventDefault()
      toggle()
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [toggle, drawer])
}

type Actions = {
  calendar: Calendar
  blocked: boolean
  create: () => void
  search: () => void
  help: () => void
}

export function useCalendarShortcuts(actions: Actions) {
  useEffect(() => {
    const { calendar: c, blocked, create, search, help } = actions
    const commands = new Map<string, () => void>([
      ['n', create],
      ['/', search],
      ['?', help],
      ['t', () => c.setDate(c.today)],
      ['d', () => c.setView('Ngày')],
      ['w', () => c.setView('Tuần')],
      ['m', () => c.setView('Tháng')],
      ['arrowleft', () => c.step(-1)],
      ['arrowright', () => c.step(1)],
    ])
    function handleKey(e: KeyboardEvent) {
      if (blocked || ignoreShortcut(e) || document.querySelector('dialog[open]')) return
      const key = e.key.toLowerCase()
      let run
      if (e.ctrlKey || e.metaKey) {
        if (!e.shiftKey && key === 'z') run = c.change.undo
      } else if (!e.shiftKey || key === '?') run = commands.get(key)
      if (!run) return
      e.preventDefault()
      void run()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [actions])
}
