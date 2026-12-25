import { useRef, useState } from 'react'
import { Button, Input } from '../components/ui/Controls'
import { Toast } from '../components/ui/Feedback'

export function ExampleForm({ save }: { save: (title: string) => Promise<void> }) {
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState(false)
  const busy = useRef(false)
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy.current) return
        setSaved(false)
        if (!title.trim()) {
          setError('Nhập tiêu đề trước khi lưu.')
          return
        }
        busy.current = true
        setError('')
        setPending(true)
        try {
          await save(title.trim())
          setSaved(true)
        } catch {
          setError('Chưa lưu được. Bạn thử lại nhé.')
        } finally {
          busy.current = false
          setPending(false)
        }
      }}
    >
      <Input
        label="Tiêu đề"
        value={title}
        error={error}
        readOnly={pending}
        onChange={(e) => {
          setError('')
          setTitle(e.target.value)
        }}
      />
      <Button primary type="submit" loading={pending}>
        Lưu
      </Button>
      {saved && <Toast message="Đã lưu bản mẫu" />}
    </form>
  )
}
