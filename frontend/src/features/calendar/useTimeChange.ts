import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import { isProblem, message, type EventService } from '../../services/eventService'
import type { EventDto } from '../../types/event'
import { project, type CalendarItem } from './calendarLayout'
import { saveChange } from './drag'
import { timeLabel } from './calendarDates'

type Change = { before: CalendarItem; after: CalendarItem }
type Notice = { text: string; failed?: boolean; saved?: Change; landed?: number }
type Options = {
  scope: string
  personal: EventService
  groups: EventService
  canEdit: (item: CalendarItem) => boolean
  reload: () => void
  ready: boolean
  visible: CalendarItem[]
}

function matches(dto: EventDto, expected: CalendarItem) {
  return (
    dto.maSuKien === expected.maSuKien &&
    (dto.maNhom ?? null) === expected.maNhom &&
    dto.tieuDe === expected.tieuDe &&
    Date.parse(dto.gioBatDau!) === Date.parse(expected.gioBatDau!) &&
    Date.parse(dto.gioKetThuc!) === Date.parse(expected.gioKetThuc!)
  )
}

// Khi mất phản hồi PUT, chỉ đọc lại theo ID. Không gửi lại lệnh ghi.
async function writeTime(service: EventService, target: CalendarItem) {
  try {
    return await saveChange(service, target)
  } catch (error) {
    if (isProblem(error) && error.status < 500) throw error
    const actual = await service.get(target.maSuKien)
    return matches(actual, target) ? actual : null
  }
}

export function useTimeChange({
  scope,
  personal,
  groups,
  canEdit,
  reload,
  ready,
  visible,
}: Options) {
  const [notice, setNotice] = useState<Notice>()
  const [pending, setPending] = useState<number>()
  const [expired, setExpired] = useState(false)
  const busy = useRef(false)
  const generation = useRef(0)
  const invalidate = useCallback(() => {
    generation.current++
  }, [])
  const clear = useCallback(() => {
    invalidate()
    setNotice(undefined)
  }, [invalidate])
  useLayoutEffect(() => {
    setNotice(undefined)
    // Rời phiên khi GET đang chờ cũng phải chặn PUT bù của tài khoản cũ.
    return invalidate
  }, [scope, invalidate])

  async function apply(change: Change, undo: boolean) {
    if (busy.current || !ready) return
    const { before, after } = change
    const target = undo ? before : after
    const service = before.maNhom === null ? personal : groups
    const id = before.maSuKien
    busy.current = true
    setPending(id)
    clear()
    const ticket = generation.current
    // Đổi kỳ, bộ lọc hoặc mở form mới làm thông báo cũ hết hiệu lực.
    function report(result: Notice) {
      if (ticket === generation.current) setNotice(result)
    }
    const failure = undo ? 'Không thể hoàn tác.' : 'Không thể đổi giờ.'
    try {
      if (!canEdit(before)) {
        report({ text: failure + ' Bạn không còn quyền sửa.', failed: true })
        return
      }
      if (undo) {
        const latest = await service.get(id)
        if (ticket !== generation.current) return
        if (!matches(latest, after) || latest.ngaySua !== after.ngaySua) {
          report({ text: 'Sự kiện đã thay đổi. Không thể hoàn tác.', failed: true })
          return
        }
      }
      const dto = await writeTime(service, target)
      if (!dto) {
        report({ text: failure + ' Kiểm tra lại giờ trên lịch.', failed: true })
        return
      }
      const confirmed = project(dto)
      const label = timeLabel(confirmed) + ' · ' + format(confirmed.date, 'dd/MM')
      report({
        text: (undo ? 'Đã hoàn tác · ' : 'Đã đổi giờ · ') + label,
        landed: id,
        saved: undo ? undefined : { before, after: confirmed },
      })
    } catch (error) {
      if (isProblem(error) && error.status === 401) setExpired(true)
      const text = isProblem(error)
        ? failure + ' ' + message(error)
        : 'Chưa rõ kết quả. Mất kết nối, hãy tải lại lịch để kiểm tra.'
      report({ text, failed: true })
    } finally {
      // Không chèn kết quả PUT vào lưới. useCalendar đọc lại đúng kỳ và quyền hiện tại.
      reload()
      busy.current = false
      setPending(undefined)
    }
  }
  // Chỉ hiện giờ và cho hoàn tác nếu danh sách mới vẫn cho thấy thẻ đó.
  const card = visible.find((item) => item.maSuKien === notice?.landed)
  const feedback = notice?.landed && !card ? undefined : notice
  const saved = feedback?.saved
  const canUndo = ready && card && saved && canEdit(card) && matches(card, saved.after)
  return {
    pending,
    expired,
    notice: feedback,
    clear,
    move: (before: CalendarItem, after: CalendarItem) => apply({ before, after }, false),
    undo: canUndo ? () => apply(saved, true) : undefined,
  }
}
