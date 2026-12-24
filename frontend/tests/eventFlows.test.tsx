import { act, render, screen, fireEvent, waitFor, renderHook } from '@testing-library/react'
import { beforeEach, afterEach, test, expect, vi } from 'vitest'
import { EventForm } from '../src/features/events/EventForm'
import { createMock } from '../src/mocks/eventService'
import { problem } from '../src/services/eventService'
import { useCalendar } from '../src/features/calendar/useCalendar'
import type { EventDto } from '../src/types/event'
import { fixtures } from '../src/mocks/fixtures'

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true
    }
    HTMLDialogElement.prototype.close = function () {
      this.open = false
    }
  }
})
afterEach(() => vi.unstubAllGlobals())
const slot = { date: new Date(2026, 11, 16), hour: 9 }
function setup() {
  const db = createMock([])
  const service = db.personal(101)
  const finish = vi.fn()
  render(<EventForm slot={slot} service={service} finish={finish} close={vi.fn()} />)
  const title = screen.getByLabelText('Tiêu đề') as HTMLInputElement
  fireEvent.change(title, { target: { value: 'Bản nháp' } })
  const submit = () => fireEvent.submit(title.form!)
  return { service, db, finish, title, submit }
}
test.each([400, 422] as const)(
  'F4.10 giữ nháp khi dịch vụ trả %s không có type',
  async (status) => {
    const { service, finish, title, submit } = setup()
    vi.spyOn(service, 'create').mockRejectedValue(problem(status))
    submit()
    expect((await screen.findByRole('alert')).textContent).toContain(
      status === 400 ? 'định dạng' : 'kết thúc',
    )
    expect(finish).not.toHaveBeenCalled()
    expect(title.value).toBe('Bản nháp')
    await waitFor(() =>
      expect(document.activeElement).toBe(
        status === 400 ? title : screen.getByLabelText('Giờ kết thúc'),
      ),
    )
  },
)
test.each([401, 403, 404] as const)('F4.10 đóng form và báo đúng lỗi %s', async (status) => {
  const { service, finish, submit } = setup()
  const save = vi.spyOn(service, 'create').mockRejectedValue(problem(status))
  submit()
  await waitFor(() => expect(finish).toHaveBeenCalledWith(problem(status).detail, status))
  expect(save).toHaveBeenCalledTimes(1)
})
test('F4.11 lưu chậm hai lần và mất phản hồi sau ghi', async () => {
  const { db, service, finish, submit } = setup()
  const commit = service.create
  const save = vi.spyOn(service, 'create').mockImplementation(async (data) => {
    await commit(data)
    throw Error('Offline')
  })
  submit()
  submit()
  await waitFor(() =>
    expect(finish).toHaveBeenCalledWith(expect.stringContaining('kiểm tra lại lịch')),
  )
  expect(save).toHaveBeenCalledTimes(1)
  expect(db.history.map((r) => r.method)).toEqual(['POST', 'GET'])
  console.log('M5', JSON.stringify(db.history))
})
test('F4.11 kiểm tra lại bị mất mạng, khóa POST đến khi đọc được danh sách', async () => {
  const { db, service, finish, submit } = setup()
  const commit = service.create
  vi.spyOn(service, 'create').mockImplementation(async (data) => {
    await commit(data)
    throw Error()
  })
  vi.spyOn(service, 'list').mockRejectedValueOnce(Error())
  submit()
  await screen.findByRole('alert')
  expect(screen.getByRole('button', { name: 'Kiểm tra lại' })).toBeTruthy()
  submit()
  await waitFor(() => expect(finish).toHaveBeenCalledOnce())
  expect(db.history.map((r) => r.method)).toEqual(['POST', 'GET'])
})
test('F4.11 A đến sau B, không dùng lại dữ liệu khi đổi tài khoản giữa lúc tải', async () => {
  const db = createMock([])
  const service = db.personal(101)
  const base = fixtures(slot.date)[5]
  const pending: ((rows: EventDto[]) => void)[] = []
  vi.spyOn(service, 'list').mockImplementation(
    () => new Promise((resolve) => pending.push(resolve)),
  )
  const factory = db.personal
  vi.spyOn(db, 'personal').mockImplementation((id) => (id === 101 ? service : factory(id)))
  const { result, rerender } = renderHook((user) => useCalendar(db, user), { initialProps: 101 })
  expect(result.current.loading).toBe(true)
  act(() => result.current.step(1))
  await act(async () => pending[1]([{ ...base, tieuDe: 'B' }]))
  await act(async () => pending[0]([{ ...base, tieuDe: 'A' }]))
  expect(result.current.visible.map((e) => e.tieuDe)).toEqual(['B'])
  act(() => result.current.step(1))
  rerender(102)
  await act(async () => pending[2]([base]))
  expect(result.current.visible).toEqual([])
  expect(result.current.loading).toBe(false)
})
test('F4.10/11 hết phiên, mất mạng khi tải rồi thử lại, phân biệt kỳ rỗng', async () => {
  const db = createMock([])
  const service = db.personal(101)
  vi.spyOn(db, 'personal').mockReturnValue(service)
  vi.spyOn(service, 'list')
    .mockRejectedValueOnce(problem(401))
    .mockRejectedValueOnce(Error())
    .mockRejectedValueOnce(problem(422))
  const { result } = renderHook(() => useCalendar(db, 101))
  for (const msg of ['đăng nhập', 'Mất kết nối', 'Kỳ xem']) {
    await waitFor(() => expect(result.current.error).toContain(msg))
    expect(result.current.visible).toHaveLength(0)
    act(() => result.current.refresh())
  }
  await waitFor(() => expect(result.current.loading).toBe(false))
  expect(result.current.error).toBeUndefined()
  expect(result.current.visible).toEqual([])
})
