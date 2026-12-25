import { useEffect } from 'react'
import type { Calendar } from './useCalendar'

export function composing(e: KeyboardEvent) {
  return e.isComposing || e.keyCode === 229
}

type Actions = {
  calendar: Calendar
  blocked: boolean
  drawer: boolean
  toggle: () => void
  create: () => void
  search: () => void
  help: () => void
}

export function useCalendarShortcuts(actions: Actions) {
  useEffect(() => {
    const { calendar: c, blocked, drawer, toggle, create, search, help } = actions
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
      if (
        blocked ||
        e.defaultPrevented ||
        composing(e) ||
        e.repeat ||
        e.altKey ||
        document.querySelector('[data-drag]')
      )
        return
      const target = e.target
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest('input,textarea,select,[role="textbox"]'))
      )
        return

      const sidebar =
        e.ctrlKey && !e.metaKey && !e.shiftKey && (e.code === 'Backslash' || e.key === '\\')
      // Chỉ cho phép đóng thanh bên khi nó là hộp thoại duy nhất.
      const dialogs = document.querySelectorAll('dialog[open]')
      if (dialogs.length && !(sidebar && drawer && dialogs.length === 1)) return

      const key = e.key.toLowerCase()
      let run
      if (sidebar) run = toggle
      else if (e.ctrlKey || e.metaKey) {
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
