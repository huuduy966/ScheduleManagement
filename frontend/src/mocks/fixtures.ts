import { addDays, parseISO, startOfWeek } from 'date-fns'
import type { EventDto } from '../types/event'
import { dayKey, localParts, zone } from '../features/calendar/calendarDates'
export const calendars = [
  { maNhom: null, name: 'Cá nhân' },
  { maNhom: 10, name: 'Nhóm SOA' },
  { maNhom: 20, name: 'Nhóm học HSK' },
]
export type CalendarId = number | null
export function palette(id: CalendarId) {
  if (id === null) return 'personal'
  return ['blue', 'green', 'orange'][(id - 1) % 3]
}
export const calendarName = (id: CalendarId) => calendars.find((c) => c.maNhom === id)?.name

const monday = new Date(2026, 11, 14)
export function fixtures(today = parseISO(localParts(new Date()).day)) {
  function sample(
    maSuKien: number,
    day: number,
    tieuDe: string,
    start: number,
    end: number,
    maNhom: CalendarId = null,
  ): EventDto {
    const date = dayKey(new Date(2026, 11, day))
    const time = (min: number) =>
      date +
      'T' +
      String(Math.floor(min / 60)).padStart(2, '0') +
      ':' +
      String(min % 60).padStart(2, '0') +
      ':00+07:00'
    return {
      maSuKien,
      tieuDe,
      maNhom,
      maNguoiTao: maNhom === 20 ? 104 : 101,
      cheDoXem: maNhom === null ? 'RiengTu' : maSuKien === 7 ? 'GioiHan' : 'CongKhai',
      danhSachNguoiXem: maSuKien === 7 ? [102] : null,
      muiGio: zone,
      trangThaiDongBo: 'NoiBo',
      ngayTao: time(0),
      ngaySua: time(0),
      ...(end === 1440
        ? { ngayBatDau: date, ngayKetThuc: date }
        : { gioBatDau: time(start), gioKetThuc: time(end) }),
    }
  }
  const rows = [
    sample(1, 14, 'Học phát triển phần mềm', 510, 660),
    sample(2, 14, 'Chạy bộ', 1050, 1110),
    sample(3, 15, 'Ôn tập HSK 4', 540, 630, 20),
    sample(4, 15, 'Duyệt giao diện', 840, 930, 10),
    sample(5, 15, 'Hoàn thiện báo cáo', 870, 960, null),
    sample(6, 16, 'Học phát triển phần mềm', 480, 600),
    sample(7, 16, 'Họp nhóm SOA', 840, 900, 10),
    sample(8, 16, 'Chạy bộ', 1050, 1095),
    sample(9, 17, 'Hạn nộp đề cương đồ án', 0, 1440),
    sample(10, 17, 'Hoàn thiện báo cáo', 600, 690, 10),
    sample(11, 17, 'Ôn tập HSK 4', 1140, 1230, 20),
    sample(12, 18, 'Thuyết trình môn học', 540, 660),
    sample(13, 18, 'Duyệt giao diện', 900, 960, 10),
    sample(14, 19, 'Ôn tập HSK 4', 570, 690, 20),
    sample(15, 20, 'Chạy bộ', 990, 1050),
  ]
  // Luôn có tuần tham chiếu M0 và một tuần theo ngày mở ứng dụng.
  const current = startOfWeek(today, { weekStartsOn: 1 })
  if (dayKey(current) !== dayKey(monday)) {
    for (const row of [...rows]) {
      const key = (row.ngayBatDau ?? row.gioBatDau!).slice(0, 10)
      const date = dayKey(addDays(current, Number(key.slice(-2)) - 14))
      const other = { ...row, maSuKien: row.maSuKien + 100 }
      for (const field of ['ngayBatDau', 'ngayKetThuc', 'gioBatDau', 'gioKetThuc'] as const) {
        if (row[field]) other[field] = row[field].replace(key, date)
      }
      rows.push(other)
    }
  }
  // Ca kiểm biên ở các ngày riêng để không làm thay đổi ảnh M0.
  rows.push(
    {
      ...sample(31, 31, 'Nghỉ năm mới', 0, 1440),
      ngayKetThuc: '2027-01-01',
      muiGio: 'America/New_York',
      moTa: 'Về nhà',
    },
    {
      ...sample(32, 31, 'Ngày nhuận', 0, 1440),
      ngayBatDau: '2028-02-29',
      ngayKetThuc: '2028-02-29',
    },
    sample(33, 9, 'Chạy sáng', 390, 420),
    sample(34, 9, 'Đọc sách', 1350, 1380),
    { ...sample(35, 9, 'Ca trực', 1410, 1439), gioKetThuc: '2026-12-10T00:30:00+07:00' },
    ...[
      'Họp lớp',
      'Chuẩn bị bản trình bày kiến trúc hướng dịch vụ',
      'Thực hành',
      'Kiểm tra báo cáo',
      'Nộp bài',
    ].map((name, i) => sample(40 + i, 9, name, 840 + i * 5, 930 + i * 5)),
  )
  return rows
}
