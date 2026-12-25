import { expect, test, vi } from 'vitest'
import { loadNotes } from '../src/features/notes/loadNotes'
import { createMockClient } from '../src/services'
import { fixtures } from '../src/mocks/fixtures'
import { problem } from '../src/services/eventService'

function clientFor(count: number) {
  const client = createMockClient(101)
  client.mode = 'api'
  delete client.mockDb
  const template = fixtures()[0]
  const events = Array.from({ length: count }, (_, i) => ({
    ...template,
    maNhom: 10,
    maSuKien: i + 1,
  }))
  client.events.list = vi.fn(async (_, group) => (group ? events : []))
  return client
}
test('F7.4 giới hạn bốn truy vấn đồng thời và không giữ thẻ bị thu hồi', async () => {
  const client = clientFor(100)
  let active = 0,
    peak = 0
  client.notes.list = async (query) => {
    if (!query?.maSuKien) return []
    peak = Math.max(peak, ++active)
    await Promise.resolve()
    active--
    if (query.maSuKien === 5) throw problem(403)
    return []
  }
  const data = await loadNotes(client, 101, [10], '2026-12', new AbortController().signal)
  expect(data.events).toHaveLength(99)
  expect(data.events.some((e) => e.maSuKien === 5)).toBe(false)
  expect(peak).toBe(4)
  expect(client.events.list).toHaveBeenCalledWith(
    { from: '2026-12-01T00:00:00+07:00', to: '2027-01-01T00:00:00+07:00' },
    10,
  )
})
test('F7.4 không xếp phần còn lại của 100 sự kiện khi đổi kỳ', async () => {
  const client = clientFor(100)
  const controller = new AbortController()
  let calls = 0
  client.notes.list = async (query) => {
    if (query?.maSuKien) {
      calls++
      controller.abort()
    }
    return []
  }
  await expect(loadNotes(client, 101, [10], '', controller.signal)).rejects.toMatchObject({
    name: 'AbortError',
  })
  expect(calls).toBe(4)
})
test('Hai ghi chú cùng sự kiện xa chỉ tra cứu một lần, không hiển thị nếu mất quyền', async () => {
  const client = clientFor(0)
  client.notes.list = async () =>
    [1, 2].map((maGhiChu) => ({
      maGhiChu,
      maNguoiViet: 101,
      maSuKien: 7,
      maNhom: null,
      noiDung: 'Cũ',
      ngayTao: '',
      ngaySua: '',
    }))
  client.events.get = vi.fn(async () => {
    throw problem(404)
  })
  const data = await loadNotes(client, 101, [], '', new AbortController().signal)
  expect(client.events.get).toHaveBeenCalledTimes(1)
  expect(data.notes).toHaveLength(0)
})
