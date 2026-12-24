import { useTheme } from '../hooks/useTheme'
import '../preview.css'
export default function CalendarPage() {
  const { toggleTheme } = useTheme()
  return (
    <main className="preview">
      <h1>Astral · Tháng 12, 2026</h1>
      <p>Dữ liệu mẫu</p>
      <article>Họp nhóm SOA · 14:00 – 15:00</article>
      <button onClick={toggleTheme}>Đổi sáng tối</button>
    </main>
  )
}
