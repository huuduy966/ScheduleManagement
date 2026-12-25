import { useState } from 'react'
import { isProblem } from '../services/eventService'

// Khi mất phản hồi, chỉ cho đọc lại. Không tự phát lại POST.
// Đối chiếu bằng ID mới và dữ liệu đã nhập, không coi bản ghi cũ trùng tên là kết quả.
export function useSaveCheck() {
  const [verify, setVerify] = useState<(() => Promise<boolean>) | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function check(read: () => Promise<boolean>) {
    setVerify(() => read)
    setBusy(true)
    try {
      const found = await read()
      setVerify(null)
      if (!found)
        setError('Chưa thấy bản ghi mới sau khi tải lại. Kiểm tra nội dung trước khi gửi lại.')
    } catch {
      setError('Chưa xác định được kết quả lưu. Hãy kiểm tra lại trước khi gửi mới.')
    } finally {
      setBusy(false)
    }
  }
  return { busy, setBusy, error, setError, check, recheck: verify ? () => check(verify) : null }
}

export function uncertain(err: unknown) {
  if (isProblem(err)) return err.status >= 500
  return !(err instanceof DOMException && err.name === 'AbortError')
}
