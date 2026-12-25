import { act, render, screen, fireEvent, waitFor, renderHook } from '@testing-library/react'
import { beforeEach, afterEach, test, expect, vi } from 'vitest'
import { EventForm } from '../src/features/events/EventForm'
import { createMock } from '../src/mocks/eventService'
import { problem } from '../src/services/eventService'
import { useCalendar } from '../src/features/calendar/useCalendar'
import type { EventDto } from '../src/types/event'
import { project } from '../src/features/calendar/calendarLayout'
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
const slot = { date: new Date(2026, 11, 16), start: 9 * 60 }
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
  console.log(
    'M5 GET A → GET B → nhận B → nhận A',
    result.current.visible.map((e) => [e.maSuKien, e.tieuDe]),
  )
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
test('F4.4 F4.9 form sửa giữ nguyên mốc qua đêm, IANA và mô tả', async () => {
  const db = createMock(fixtures(slot.date))
  const service = db.personal(101)
  for (const id of [35, 31]) {
    const old = await service.get(id)
    const finish = vi.fn()
    const { unmount } = render(
      <EventForm
        slot={slot}
        service={service}
        item={project(old)}
        finish={finish}
        close={vi.fn()}
      />,
    )
    const title = screen.getByLabelText('Tiêu đề') as HTMLInputElement
    fireEvent.change(title, { target: { value: 'Đổi tên' } })
    fireEvent.submit(title.form!)
    await waitFor(() => expect(finish).toHaveBeenCalledOnce())
    const saved = await service.get(id)
    expect(saved).toMatchObject({ tieuDe: 'Đổi tên', muiGio: old.muiGio, moTa: old.moTa ?? null })
    const body = db.history.at(-2)!.body!
    expect(Object.keys(body).sort()).toEqual(
      (id === 35
        ? ['gioBatDau', 'gioKetThuc', 'tieuDe']
        : ['ngayBatDau', 'ngayKetThuc', 'tieuDe']
      ).sort(),
    )
    expect(body).toMatchObject(
      id === 35
        ? { gioBatDau: old.gioBatDau, gioKetThuc: old.gioKetThuc }
        : { ngayBatDau: old.ngayBatDau, ngayKetThuc: old.ngayKetThuc },
    )
    console.log('GET → PUT → GET', JSON.stringify({ old, body, saved }))
    unmount()
  }
})
test('F4.5 F4.6 tạo 10 phút đúng một lần, tên sai không gửi', async () => {
  const { title, db, submit, finish } = setup()
  fireEvent.change(title, { target: { value: ' '.repeat(3) } })
  submit()
  await screen.findByRole('alert')
  expect(db.history).toHaveLength(0)
  fireEvent.change(title, { target: { value: 'Học' } })
  fireEvent.change(screen.getByLabelText('Giờ kết thúc'), { target: { value: '09:10' } })
  submit()
  submit()
  await waitFor(() => expect(finish).toHaveBeenCalledOnce())
  expect(db.history).toHaveLength(1)
  expect(db.history[0].body).toEqual({
    tieuDe: 'Học',
    gioBatDau: '2026-12-16T09:00:00+07:00',
    gioKetThuc: '2026-12-16T09:10:00+07:00',
  })
  console.log('F4.5 POST', JSON.stringify(db.history))
})
test('F4.7 F4.10 hủy xóa, rồi phát hiện sự kiện đã mất bằng GET 404', async () => {
  const { EventDetails } = await import('../src/features/events/EventDetails')
  const db = createMock(fixtures(slot.date))
  const item = project(fixtures(slot.date)[5])
  const finish = vi.fn()
  const { result } = renderHook(() => useCalendar(db, 101))
  await waitFor(() => expect(result.current.loading).toBe(false))
  const ui = render(
    <EventDetails item={item} calendar={result.current} close={vi.fn()} finish={finish} />,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Xóa' }))
  fireEvent.click(screen.getByRole('button', { name: 'Giữ lại' }))
  expect(db.history.filter((r) => r.method === 'DELETE')).toHaveLength(0)
  ui.unmount()
  await db.personal(101).remove(6)
  render(<EventDetails item={item} calendar={result.current} close={vi.fn()} finish={finish} />)
  await waitFor(() => expect(finish).toHaveBeenCalledWith(problem(404).detail, 404))
  expect(screen.queryByRole('button', { name: 'Chỉnh sửa' })).toBeNull()
})
