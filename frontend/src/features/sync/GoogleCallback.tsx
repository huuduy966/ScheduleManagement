import { useEffect, useRef } from 'react'

export function googleChannel(state: string) {
  return new BroadcastChannel('astral.google.' + state)
}

// Tab phụ không có JWT. Chỉ tab đang chờ đúng state mới thực hiện đổi mã.
export default function GoogleCallback({ search }: { search: string }) {
  const sent = useRef(false)
  useEffect(() => {
    if (sent.current) return
    sent.current = true
    const params = new URLSearchParams(search)
    const state = params.get('state')
    window.history.replaceState(null, '', window.location.pathname)
    if (!state) return
    const channel = googleChannel(state)
    channel.postMessage({
      state,
      code: params.get('code'),
      error: params.get('error'),
      path: window.location.pathname,
    })
    channel.close()
  }, [search])
  return (
    <p role="status">Quay lại tab Astral ban đầu để kiểm tra liên kết. Bạn có thể đóng tab này.</p>
  )
}
