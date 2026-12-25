import { useState } from 'react'
import { CircleHelp } from 'lucide-react'
import {
  Button,
  IconButton,
  Input,
  Select,
  Checkbox,
  SegmentedControl,
} from '../components/ui/Controls'
import { Dialog, Popover, LoadState } from '../components/ui/Feedback'
import { useTheme } from '../hooks/useTheme'
import { ExampleForm } from './ExampleForm'
import css from './design.module.css'
import { motion, useReducedMotion } from 'motion/react'

const states = ['Đang tải', 'Trống', 'Lỗi mạng', 'Xong'] as const
export default function DesignSystemPage() {
  const reduce = useReducedMotion()
  const { toggleTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [draft, setDraft] = useState('')
  const [state, setState] = useState<(typeof states)[number]>('Đang tải')
  function close() {
    if (draft) setConfirm(true)
    else setOpen(false)
  }
  return (
    <main className={css.page}>
      <header>
        <h1>Thử điều khiển</h1>
        <Button onClick={toggleTheme}>Đổi sáng tối</Button>
      </header>
      <section>
        <h2>Be Vietnam Pro · 400 / 500 / 600</h2>
        <p>
          Lịch trình · <span>Thứ Tư</span> · <strong>Họp nhóm SOA</strong>
        </p>
        <div className={css.colors}>
          {['color-primary', 'text-accent', 'error', 'success', 'warning'].map((name) => (
            <span key={name} style={{ color: 'var(--' + name + ')' }}>
              {name}
            </span>
          ))}
        </div>
      </section>
      <section>
        <h2>Nút và biểu mẫu</h2>
        <p>
          Thử rê chuột hoặc dùng Tab để xem trạng thái. Để trống tiêu đề rồi bấm Lưu để thử báo lỗi.
        </p>
        <div>
          <Button disabled>Vô hiệu</Button>
          <Button loading>Lưu</Button>
          <IconButton label="Xem trợ giúp">
            <CircleHelp size={18} />
          </IconButton>
          <Checkbox label="Cả ngày" />
        </div>
        <Select label="Lịch">
          <option>Cá nhân</option>
          <option>Nhóm SOA</option>
        </Select>
        <ExampleForm save={() => new Promise((resolve) => setTimeout(resolve, 800))} />
      </section>
      <section>
        <h2>Tải lịch</h2>
        <SegmentedControl options={states} label="Trạng thái" value={state} onChange={setState} />
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          key={state}
        >
          <LoadState state={state} retry={() => setState('Xong')} />
        </motion.div>
      </section>
      <section>
        <h2>Lớp nổi</h2>
        <div>
          <Button onClick={() => setOpen(true)}>Mở hộp thoại</Button>
          <Popover label="Xem chi tiết">Họp nhóm SOA · 14:00</Popover>
        </div>
      </section>
      {open && (
        <Dialog label="Viết thử" onClose={close}>
          <Input
            data-initial
            label="Nội dung nháp"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button onClick={close}>Bỏ nháp</Button>
        </Dialog>
      )}
      {confirm && (
        <Dialog label="Bỏ phần vừa nhập?" onClose={() => setConfirm(false)}>
          <Button data-initial onClick={() => setConfirm(false)}>
            Giữ lại
          </Button>
          <Button
            onClick={() => {
              setDraft('')
              setConfirm(false)
              setOpen(false)
            }}
          >
            Bỏ bản nháp
          </Button>
        </Dialog>
      )}
    </main>
  )
}
