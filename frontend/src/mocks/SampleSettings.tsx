import { useState } from 'react'
import { Button, Select, Checkbox } from '../components/ui/Controls'
import type { Calendar } from '../features/calendar/useCalendar'
export function SampleSettings({
  calendar: c,
  apply,
}: {
  calendar: Calendar
  apply: (user: number) => void
}) {
  const [user, setUser] = useState(c.user)
  const db = c.db!
  const group = db
    .calendars(c.user)
    .find((g) => g.maNhom != null && db.canManage(c.user, g.maNhom))
  const [shared, setShared] = useState(group ? db.shared.has(group.maNhom!) : false)
  return (
    <>
      <Select label="Tài khoản mẫu" value={user} onChange={(e) => setUser(Number(e.target.value))}>
        {[101, 102, 103, 104].map((id) => (
          <option key={id} value={id}>
            Tài khoản {id}
          </option>
        ))}
        {c.user > 104 && <option value={c.user}>Tài khoản {c.user}</option>}
      </Select>
      {group && (
        <Checkbox
          label={'Mở lịch chung · ' + group.name}
          checked={shared}
          onChange={() => setShared(!shared)}
        />
      )}
      <small>
        Khi chuyển tài khoản, lịch quay về hôm nay. Tải lại trang sẽ khôi phục dữ liệu mẫu ban đầu.
      </small>
      <Button
        primary
        onClick={() => {
          if (group?.maNhom) {
            db.teams.share(c.user, group.maNhom, shared)
          }
          apply(user)
        }}
      >
        Áp dụng
      </Button>
      <Button
        onClick={() => {
          c.setDate(new Date(2026, 11, 16))
          c.setView('Tuần')
          apply(c.user)
        }}
      >
        Mở tuần mẫu 14–20/12/2026
      </Button>
    </>
  )
}
