import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { CalendarGrid } from '../src/features/calendar/CalendarGrid'
import { useCalendar } from '../src/features/calendar/useCalendar'
import { createMock } from '../src/mocks/eventService'
import { fixtures } from '../src/mocks/fixtures'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('F5.2 F5.3 hủy, mất capture, không đổi ô: 0 lần ghi. Thả hợp lệ: đúng 1 PUT', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-16T13:25:00+07:00'))
  const db = createMock(fixtures())
  const create = vi.fn()
  function Grid() {
    const calendar = useCalendar(db, 101)
    return <CalendarGrid calendar={calendar} create={create} show={vi.fn()} />
  }
  render(<Grid />)
  const card = await screen.findByRole('button', { name: /Học phát triển phần mềm/ })
  const grid = screen.getByRole('region')
  // Hình học giả lập 1 px/phút, lưới đang cuộn tới 07:00.
  grid.getBoundingClientRect = () => new DOMRect(0, 0, 400, 800)
  grid.querySelector('[data-all-day]')!.getBoundingClientRect = () => new DOMRect(0, 20, 400, 40)
  card.parentElement!.getBoundingClientRect = () => new DOMRect(50, -360, 350, 1440)
  card.getBoundingClientRect = () => new DOMRect(55, 120, 340, 118)
  Object.assign(card, { setPointerCapture: vi.fn(), hasPointerCapture: () => false })
  const pointer = { pointerId: 2, button: 0, isPrimary: true, pointerType: 'mouse', clientX: 100 }
  function drag(y: number) {
    fireEvent.pointerDown(card, { ...pointer, clientY: 180 })
    fireEvent.pointerMove(window, { ...pointer, clientY: y })
  }
  const up = (clientY: number) => fireEvent.pointerUp(window, { ...pointer, clientY })
  const writes = () => db.history.filter((row) => row.method !== 'GET')
  for (const cancel of [
    () => fireEvent.pointerCancel(window, pointer),
    () => fireEvent.lostPointerCapture(card, pointer),
    () => fireEvent.keyDown(window, { key: 'Escape' }),
    () => fireEvent(window, new Event('blur')),
  ]) {
    drag(240)
    expect(grid.querySelector('[data-preview]')).toBeTruthy()
    cancel()
    up(240)
    expect(grid.querySelector('[data-preview]')).toBeNull()
  }
  drag(186)
  up(186)
  expect(writes()).toHaveLength(0)
  expect(create).not.toHaveBeenCalled()
  drag(240)
  expect(writes()).toHaveLength(0)
  up(240)
  up(240)
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: /Học phát triển phần mềm.*09:00 – 11:00/ }),
    ).toBeTruthy(),
  )
  expect(writes()).toHaveLength(1)
  expect(writes()[0]).toMatchObject({
    method: 'PUT',
    url: '/api/events/6',
    body: {
      gioBatDau: '2026-12-16T02:00:00.000Z',
      gioKetThuc: '2026-12-16T04:00:00.000Z',
    },
  })
  console.log(writes())
})
