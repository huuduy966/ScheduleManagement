import { useState } from 'react'
import { Button, Select, Checkbox } from '../../components/ui/Controls'
import { Dialog } from '../../components/ui/Feedback'
import type { Calendar } from '../calendar/useCalendar'
import type { CalendarItem } from '../calendar/calendarLayout'
import type { Visibility } from '../../types/event'
import { toViewerRequest } from './eventMapper'
import { isProblem, message } from '../../services/eventService'
import type { Outcome } from './EventForm'
import css from './events.module.css'
type Choice = { cheDoXem: Visibility; danhSachNguoiXem: number[] }
export function ViewerPicker({
  members,
  value,
  change,
}: {
  members: number[]
  value: Choice
  change: (v: Choice) => void
}) {
  const ids = value.danhSachNguoiXem
  return (
    <div className={css.form}>
      <Select
        label="Chế độ xem sự kiện"
        name="viewers"
        value={value.cheDoXem}
        onChange={(e) =>
          change({ ...value, cheDoXem: e.target.value === 'GioiHan' ? 'GioiHan' : 'CongKhai' })
        }
      >
        <option value="CongKhai">Theo lịch chung</option>
        <option value="GioiHan">Chỉ người được chọn</option>
      </Select>
      {value.cheDoXem === 'GioiHan' && (
        <>
          <small>Người được chọn vẫn xem được khi lịch chung tắt.</small>
          {members.map((id) => (
            <Checkbox
              key={id}
              label={'Thành viên ' + id}
              checked={ids.includes(id)}
              onChange={() =>
                change({
                  ...value,
                  danhSachNguoiXem: ids.includes(id) ? ids.filter((n) => n !== id) : [...ids, id],
                })
              }
            />
          ))}
        </>
      )}
    </div>
  )
}
export function ViewerDialog({
  calendar: c,
  item,
  finish,
  close,
}: {
  calendar: Calendar
  item: CalendarItem
  finish: Outcome
  close: () => void
}) {
  const [value, setValue] = useState<Choice>({
    cheDoXem: item.cheDoXem,
    danhSachNguoiXem: item.danhSachNguoiXem ?? [],
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  async function save() {
    if (saving) return
    setSaving(true)
    try {
      await c.db.setViewers(
        c.user,
        item.maSuKien,
        toViewerRequest({ tieuDe: item.tieuDe, ...value }),
      )
      finish('Đã cập nhật người xem.')
    } catch (err) {
      if (isProblem(err) && [401, 403, 404].includes(err.status)) finish(message(err), err.status)
      else setError(isProblem(err) ? err.detail : 'Không thể lưu quyền. Hãy thử lại.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Dialog
      label="Người xem"
      onClose={() => {
        if (!saving) close()
      }}
    >
      <p>{item.tieuDe}</p>
      <ViewerPicker
        members={c.db.teams.members(c.user, item.maNhom!)}
        value={value}
        change={(v) => {
          setValue(v)
          setError('')
        }}
      />
      {error && <p role="alert">{error}</p>}
      <div className={css.actions}>
        <Button disabled={saving} onClick={close}>
          Hủy
        </Button>
        <Button primary loading={saving} onClick={save}>
          Lưu quyền
        </Button>
      </div>
    </Dialog>
  )
}
