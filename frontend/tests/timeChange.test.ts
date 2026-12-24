import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useCalendar } from '../src/features/calendar/useCalendar'
import { changeTime } from '../src/features/calendar/drag'
import { fixtures } from '../src/mocks/fixtures'
import { createMock } from '../src/mocks/eventService'
import { problem } from '../src/services/eventService'

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-16T13:25:00+07:00'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function gate() {
  let release!: () => void
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  return { wait, release }
}

async function setup(id = 6) {
  const db = createMock(fixtures())
  const { result, unmount } = renderHook(() => useCalendar(db, 101))
  const current = () => result.current
  const ready = () => waitFor(() => expect(current().loading).toBe(false))
  await ready()
  if (id === 35)
    await act(async () => {
      current().step(-1)
    })
  const find = () => current().visible.find((item) => item.maSuKien === id)
  const before = find()!
  const after = changeTime(before, 'move', before.from, 0, before.from, 60)!
  const service = before.maNhom == null ? current().personal : current().groups
  const move = () => current().change.move(before, after)
  const undo = () => current().change.undo!()
  const writes = () => db.history.filter((e) => e.method !== 'GET')
  function trace() {
    console.log(
      'Timeline',
      db.history.map((e) => [e.method, e.url, e.status, e.body?.gioBatDau, e.body?.gioKetThuc]),
    )
    expect(writes().some((e) => e.method === 'POST')).toBe(false)
  }
  return { db, service, before, after, find, current, move, undo, writes, trace, unmount }
}

test('F5.4 rời phiên trong lúc kiểm tra trước hoàn tác không ghi PUT bù', async () => {
  const { move, undo, service, writes, unmount } = await setup()
  await act(move)
  const check = gate(),
    get = service.get
  vi.spyOn(service, 'get').mockImplementationOnce(async (id) => {
    await check.wait
    return get(id)
  })
  let task!: Promise<void>
  act(() => {
    task = undo()
  })
  unmount()
  check.release()
  await task
  expect(writes()).toHaveLength(1)
})

test('F5.5 đã ghi nhưng mất quyền đọc khi tải lại, không lộ giờ qua thông báo', async () => {
  const { move, service, current, find } = await setup()
  vi.spyOn(service, 'list').mockResolvedValueOnce([])
  await act(move)
  expect(find()).toBeUndefined()
  expect(current().change.notice).toBeUndefined()
  expect(current().change.undo).toBeUndefined()
})

test('F5.5 ngắt mạng cả khi đối chiếu và tải lại, Thử lại chỉ đọc', async () => {
  const { move, service, current, find, after, trace, writes } = await setup()
  const save = service.update
  vi.spyOn(service, 'update').mockImplementationOnce(async (id, data) => {
    await save(id, data)
    throw Error('Mất phản hồi')
  })
  vi.spyOn(service, 'get').mockRejectedValueOnce(Error('Offline'))
  vi.spyOn(service, 'list').mockRejectedValueOnce(Error('Offline'))
  await act(move)
  expect(current().error).toMatch(/Mất kết nối/)
  expect(current().change.undo).toBeUndefined()
  expect(current().change.notice?.text).toMatch(/Chưa rõ/)
  await act(async () => current().refresh())
  expect(find()?.start).toBe(after.start)
  expect(writes()).toHaveLength(1)
  trace()
})

test('F5.4 mất phản hồi sau PUT bù, xác nhận bằng GET không lặp ghi', async () => {
  const { move, undo, service, current, find, before, trace, writes } = await setup()
  await act(move)
  const save = service.update
  vi.spyOn(service, 'update').mockImplementationOnce(async (id, data) => {
    await save(id, data)
    throw Error('Mất phản hồi')
  })
  await act(undo)
  expect(find()?.start).toBe(before.start)
  expect(current().change.notice?.text).toMatch(/Đã hoàn tác/)
  expect(writes()).toHaveLength(2)
  trace()
})

test('F5.4 bấm đúp chỉ ghi một lần mỗi chiều, chờ PUT bù, giữ ca qua đêm', async () => {
  const { current, undo, writes, service, trace, find } = await setup(35)
  const night = find()!
  const shifted = changeTime(night, 'move', night.to, 10, night.to, 15 + 10)!
  const submit = () => current().change.move(night, shifted)
  await act(async () => {
    await Promise.all([submit(), submit()])
  })
  expect(writes()).toHaveLength(1)
  const hold = gate()
  const save = service.update
  vi.spyOn(service, 'update').mockImplementationOnce(async (id, data) => {
    await hold.wait
    return save(id, data)
  })
  let task!: Promise<void>
  await act(async () => {
    task = undo()
    void current().change.undo?.()
  })
  expect(current().change.pending).toBe(35)
  expect(find()?.start).toBe(1425)
  expect(current().change.undo).toBeUndefined()
  await act(async () => {
    hold.release()
    await task
  })
  expect(writes()).toHaveLength(2)
  expect(writes()[1].body).toEqual({
    tieuDe: night.tieuDe,
    gioBatDau: night.gioBatDau,
    gioKetThuc: night.gioKetThuc,
  })
  expect(find()?.start).toBe(1410)
  trace()
})

test('F5.4 Lỗi PUT bù tải lại, giữ mốc đã lưu, không hiện Hoàn tác cũ', async () => {
  const { move, undo, current, find, after, service, writes, trace } = await setup()
  await act(move)
  const reload = vi.spyOn(service, 'list')
  const update = vi.spyOn(service, 'update').mockRejectedValueOnce(problem(422))
  await act(undo)
  expect(update).toHaveBeenCalledOnce()
  expect(reload).toHaveBeenCalledOnce()
  expect(current().change.notice?.text).toMatch(/Không thể hoàn tác/)
  expect(current().change.undo).toBeUndefined()
  expect(find()?.start).toBe(after.start)
  expect(writes()).toHaveLength(1)
  trace()
})
test('F5.4 không ghi đè khi sự kiện đã được sửa lần nữa', async () => {
  const { move, undo, service, after, find, current, writes } = await setup()
  await act(move)
  await service.update(6, {
    tieuDe: 'Đã đổi tên',
    gioBatDau: after.gioBatDau,
    gioKetThuc: after.gioKetThuc,
  })
  await act(undo)
  expect(writes()).toHaveLength(2)
  expect(current().change.notice?.text).toMatch(/đã thay đổi/)
  expect(find()?.tieuDe).toBe('Đã đổi tên')
})

test.each(['lọc', 'kỳ'] as const)('F5.5 PUT trễ, đổi %s trước khi nhận phản hồi', async (mode) => {
  const { current, move, service, find, writes, trace, after } = await setup()
  const hold = gate(),
    save = service.update
  vi.spyOn(service, 'update').mockImplementationOnce(async (id, data) => {
    await hold.wait
    return save(id, data)
  })
  let task!: Promise<void>
  act(() => {
    task = move()
  })
  await act(async () => {
    if (mode === 'lọc') current().toggle(null)
    else current().step(-1)
  })
  expect(find()).toBeUndefined()
  await act(async () => {
    hold.release()
    await task
  })
  expect(current().change.undo).toBeUndefined()
  expect(current().change.notice).toBeUndefined()
  expect(find()).toBeUndefined()
  expect(writes()).toHaveLength(1)
  if (mode === 'kỳ') expect(current().visible.some((e) => e.maSuKien === 35)).toBe(true)
  await act(async () => {
    if (mode === 'lọc') current().toggle(null)
    else current().step(1)
  })
  expect(find()?.start).toBe(after.start)
  trace()
})
test.each([true, false])('F5.5 mất mạng, đã ghi = %s, chỉ đọc đối chiếu', async (saved) => {
  const { service, move, find, current, before, after, writes, trace } = await setup()
  const save = service.update
  const put = vi.spyOn(service, 'update').mockImplementationOnce(async (id, data) => {
    if (saved) await save(id, data)
    throw new Error('Mất kết nối')
  })
  const get = vi.spyOn(service, 'get')
  await act(move)
  expect(put).toHaveBeenCalledOnce()
  expect(get).toHaveBeenCalledWith(6)
  expect(find()?.start).toBe(saved ? after.start : before.start)
  expect(!!current().change.undo).toBe(saved)
  expect(writes()).toHaveLength(saved ? 1 : 0)
  trace()
})
test.each([true, false])('F5.5 403 nhóm, còn quyền đọc = %s', async (readable) => {
  const { db, service, current, move, find, writes, trace } = await setup(7)
  const list = service.list
  vi.spyOn(service, 'list').mockImplementation(async (range) =>
    (await list(range)).filter((e) => readable || e.maSuKien !== 7),
  )
  vi.spyOn(service, 'update').mockImplementationOnce(async () => {
    vi.spyOn(db, 'canManage').mockReturnValue(false)
    throw problem(403)
  })
  await act(move)
  expect(current().change.undo).toBeUndefined()
  expect(!!find()).toBe(readable)
  if (readable) expect(current().canEdit(find()!)).toBe(false)
  else expect(current().next?.maSuKien).not.toBe(7)
  expect(writes()).toHaveLength(0)
  trace()
})
