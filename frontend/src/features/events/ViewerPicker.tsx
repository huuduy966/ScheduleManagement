import { useEffect, useState } from 'react'
import { Button, Select, Checkbox } from '../../components/ui/Controls'
import { Dialog } from '../../components/ui/Feedback'
import type { Calendar } from '../calendar/useCalendar'
import type { CalendarItem } from '../calendar/calendarLayout'
import type { Visibility } from '../../types/event'
import type { GroupMemberDto } from '../../types/group'
import { toViewerRequest } from './eventMapper'
import { isProblem, message } from '../../services/eventService'
import type { Outcome } from './EventForm'
import css from './events.module.css'

type Choice = { cheDoXem: Visibility; danhSachNguoiXem: number[] }

export function ViewerPicker({
  members,
  value,
  change,
  mode = 'mock',
}: {
  members: GroupMemberDto[]
  value: Choice
  change: (v: Choice) => void
  mode?: 'mock' | 'api'
}) {
  const ids = value.danhSachNguoiXem
  const selectable = members.filter((m) => !m.laTruongNhom)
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
          {selectable.length === 0 && <small>Nhóm chưa có thành viên khác.</small>}
          {selectable.map((m) => (
            <Checkbox
              key={m.maND}
              label={mode === 'api' ? `${m.hoTen} (${m.email})` : 'Thành viên ' + m.maND}
              checked={ids.includes(m.maND)}
              onChange={() =>
                change({
                  ...value,
                  danhSachNguoiXem: ids.includes(m.maND)
                    ? ids.filter((n) => n !== m.maND)
                    : [...ids, m.maND],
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
  const [members, setMembers] = useState<GroupMemberDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    c.listMembers(item.maNhom!)
      .then((rows) => {
        if (active) {
          setMembers(rows)
          setLoading(false)
        }
      })
      .catch((err) => {
        if (!active) return
        setLoading(false)
        if (isProblem(err) && [401, 403, 404].includes(err.status)) finish(message(err), err.status)
        else setError(isProblem(err) ? message(err) : 'Không thể tải danh sách thành viên.')
      })
    return () => {
      active = false
    }
  }, [c, item.maNhom, finish])

  async function save() {
    if (saving || loading) return
    setSaving(true)
    try {
      await c.setViewers(item.maSuKien, toViewerRequest({ tieuDe: item.tieuDe, ...value }))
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
      {loading ? (
        <p role="status">Đang tải thành viên…</p>
      ) : (
        <ViewerPicker
          mode={c.mode}
          members={members}
          value={value}
          change={(v) => {
            setValue(v)
            setError('')
          }}
        />
      )}
      {error && <p role="alert">{error}</p>}
      <div className={css.actions}>
        <Button disabled={saving} onClick={close}>
          Hủy
        </Button>
        <Button primary loading={saving} disabled={loading} onClick={save}>
          Lưu quyền
        </Button>
      </div>
    </Dialog>
  )
}
