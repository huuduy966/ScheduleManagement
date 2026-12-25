import { Dialog } from '../../components/ui/Feedback'
import css from './shortcuts.module.css'
const rows = [
  ['Tạo sự kiện', 'N'],
  ['Tìm sự kiện', '/'],
  ['Hôm nay', 'T'],
  ['Ngày · Tuần · Tháng', 'D W M'],
  ['Kỳ trước · Kỳ sau', '← →'],
  ['Lịch nhỏ · Ngày', '← →'],
  ['Lịch nhỏ · Tuần', '↑ ↓'],
  ['Thanh bên', 'Ctrl + \\'],
  ['Đóng hoặc hủy', 'Esc'],
  ['Hoàn tác dời lịch', 'Ctrl/Cmd + Z'],
  ['Phím tắt', '?'],
]
export function ShortcutHelp({ close }: { close: () => void }) {
  return (
    <Dialog label="Phím tắt" onClose={close}>
      <dl className={css.list}>
        {rows.map(([action, keys], i) => (
          <div key={action} style={{ animationDelay: i * 18 + 'ms' }}>
            <dt>{action}</dt>
            <dd>
              <kbd>{keys}</kbd>
            </dd>
          </div>
        ))}
      </dl>
    </Dialog>
  )
}
