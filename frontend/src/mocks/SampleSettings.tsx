import { useState } from 'react'
import { Button, Select, Checkbox } from '../components/ui/Controls'
import type { Calendar } from '../features/calendar/useCalendar'
import { calendars } from './fixtures'
export function SampleSettings({
  calendar: c,
  apply,
}: {
  calendar: Calendar
  apply: (user: number) => void
}) {
  const [user, setUser] = useState(c.user)
  const group = calendars.find((g) => g.maNhom != null && c.db.canManage(c.user, g.maNhom))
  const [shared, setShared] = useState(group ? c.db.shared.has(group.maNhom!) : false)
  return (
    <>
      <Select label="Tài khoản mẫu" value={user} onChange={(e) => setUser(Number(e.target.value))}>
        <option value="101">101 · Minh Khánh, trưởng nhóm SOA</option>
        <option value="102">102 · Thành viên nhóm SOA</option>
        <option value="103">103 · Thành viên nhóm SOA</option>
        <option value="104">104 · Trưởng nhóm học HSK</option>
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
            if (shared) c.db.shared.add(group.maNhom)
            else c.db.shared.delete(group.maNhom)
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
