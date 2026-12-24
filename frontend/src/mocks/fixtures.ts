// Khung M0 nhìn từ tài khoản 101. Dữ liệu hiển thị đã lọc quyền, không phải payload API.
export const today = new Date(2026, 11, 16)
export const now = 13 * 60 + 25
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

// Mốc phút tính từ 00:00 giờ Việt Nam. Cặp trùng thứ Ba có sẵn làn để so bố cục ở FE-3.
function sample(
  maSuKien: number,
  day: number,
  tieuDe: string,
  start: number,
  end: number,
  maNhom: CalendarId = null,
  lane?: 0 | 1,
) {
  return {
    maSuKien,
    date: new Date(2026, 11, day),
    tieuDe,
    start,
    end,
    maNhom,
    lane,
    allDay: false,
  }
}
export type Sample = ReturnType<typeof sample>
export const events: Sample[] = [
  sample(1, 14, 'Học phát triển phần mềm', 510, 660),
  sample(2, 14, 'Chạy bộ', 1050, 1110),
  sample(3, 15, 'Ôn tập HSK 4', 540, 630, 20),
  sample(4, 15, 'Duyệt giao diện', 840, 930, 10, 0),
  sample(5, 15, 'Hoàn thiện báo cáo', 870, 960, null, 1),
  sample(6, 16, 'Học phát triển phần mềm', 480, 600),
  sample(7, 16, 'Họp nhóm SOA', 840, 900, 10),
  sample(8, 16, 'Chạy bộ', 1050, 1095),
  { ...sample(9, 17, 'Hạn nộp đề cương đồ án', 0, 1440), allDay: true },
  sample(10, 17, 'Hoàn thiện báo cáo', 600, 690, 10),
  sample(11, 17, 'Ôn tập HSK 4', 1140, 1230, 20),
  sample(12, 18, 'Thuyết trình môn học', 540, 660),
  sample(13, 18, 'Duyệt giao diện', 900, 960, 10),
  sample(14, 19, 'Ôn tập HSK 4', 570, 690, 20),
  sample(15, 20, 'Chạy bộ', 990, 1050),
]
