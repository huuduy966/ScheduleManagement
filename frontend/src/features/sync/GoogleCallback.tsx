import { useEffect } from 'react'
import { Button } from '../../components/ui/Controls'
import { css } from '../../components/layout/Workspace'

export const googleCompletePath = '/oauth/google/complete'

export function googleChannel(state: string) {
  return new BroadcastChannel('astral.google.' + state)
}

// Tab phụ không giữ JWT. Chỉ đóng sau khi tab gốc đã nhận đúng lượt liên kết.
export default function GoogleCallback({ search }: { search: string }) {
  const params = new URLSearchParams(search)
  const state = params.get('state')
  const path = window.location.pathname
  const direct = path === googleCompletePath
  useEffect(() => {
    window.history.replaceState(null, '', path)
    if (!state || typeof BroadcastChannel === 'undefined') return
    const channel = googleChannel(state)
    channel.onmessage = ({ data }) => {
      if (data?.received !== state) return
      channel.close()
      window.close()
    }
    // Đợi lần mount ổn định trong StrictMode trước khi phát mã một lần.
    const send = window.setTimeout(() => {
      const values = new URLSearchParams(search)
      const payload = direct
        ? { result: values.get('result') }
        : { code: values.get('code'), error: values.get('error') }
      channel.postMessage({ state, path, ...payload })
    }, 0)
    const timeout = window.setTimeout(() => channel.close(), 5000)
    return () => {
      window.clearTimeout(send)
      window.clearTimeout(timeout)
      channel.close()
    }
  }, [direct, path, search, state])
  return (
    <div className={css.sky}>
      <div className={css.guest}>
        <section>
          <h2>Google Calendar</h2>
          <p role="status">
            {!state && 'Yêu cầu không hợp lệ hoặc đã hết hạn. '}
            Quay lại tab Astral ban đầu để kiểm tra liên kết.
          </p>
          <Button onClick={() => window.close()}>Đóng cửa sổ</Button>
        </section>
      </div>
    </div>
  )
}
