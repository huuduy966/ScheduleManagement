import { type Ref, useEffect, useRef, useState } from 'react'
import { googleChannel, googleCompletePath } from './GoogleCallback'
import { Button } from '../../components/ui/Controls'
import { Dialog } from '../../components/ui/Feedback'
import { Confirm, css } from '../../components/layout/Workspace'
import { isProblem, message } from '../../services/eventService'
import type { EventDto } from '../../types/event'
import type { SyncResultDto } from '../../types/sync'
import { useSession } from '../auth/SessionProvider'
import { labels } from './labels'

export function GoogleLink({
  buttonRef,
  disabled,
}: {
  buttonRef: Ref<HTMLButtonElement>
  disabled?: boolean
}) {
  const { client, mode, user, refresh, refreshProfile } = useSession()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [manualUrl, setManualUrl] = useState('')
  const [canRecheck, setCanRecheck] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<BroadcastChannel | null>(null)
  const [waiting, setWaiting] = useState(false)
  const attempt = useRef(0)
  useEffect(
    () => () => {
      attempt.current++
      pending.current?.close()
      pending.current = null
    },
    [],
  )

  if (!user) return null

  async function mockLink(on: boolean) {
    if (on) await client.sync.linkGoogle({ authorizationCode: 'mock', redirectUri: '', state: '' })
    else await client.sync.unlinkGoogle()
    refresh()
    setOpen(false)
  }

  async function startLiveLink() {
    const tab = window.open('about:blank', '_blank', 'popup,width=520,height=700')
    if (tab) tab.opener = null
    const current = ++attempt.current
    pending.current?.close()
    pending.current = null
    setCanRecheck(false)
    setNotice('')
    setManualUrl('')
    setWaiting(false)
    setBusy(true)
    setError('')
    try {
      const data = await client.sync.getGoogleUrl()
      if (current !== attempt.current) {
        tab?.close()
        return
      }
      const url = new URL(data.url)
      const localConsent =
        import.meta.env.DEV &&
        ['localhost', '127.0.0.1'].includes(url.hostname) &&
        [
          window.location.origin,
          new URL(client.http?.baseUrl ?? '/', window.location.origin).origin,
        ].includes(url.origin)
      if (url.origin !== 'https://accounts.google.com' && !localConsent)
        throw Error('Địa chỉ cấp quyền Google không hợp lệ.')
      const redirectUri = url.searchParams.get('redirect_uri')
      if (!redirectUri || !data.state || url.searchParams.get('state') !== data.state)
        throw Error('Đường dẫn liên kết không hợp lệ.')
      const redirect = new URL(redirectUri)
      const direct = redirect.pathname.endsWith('/auth/google/callback')
      if (
        !direct &&
        (redirect.origin !== window.location.origin ||
          !['/sync', '/profile'].includes(redirect.pathname))
      )
        throw Error('Địa chỉ nhận kết quả Google không khớp với tab Astral.')
      if (typeof BroadcastChannel === 'undefined' && !direct)
        throw Error('Trình duyệt không hỗ trợ nhận kết quả Google. Hãy thử trình duyệt khác.')
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = googleChannel(data.state)
        pending.current = channel
        channel.onmessage = async ({ data: reply }) => {
          if (
            channel !== pending.current ||
            reply?.state !== data.state ||
            reply.path !== (direct ? googleCompletePath : redirect.pathname)
          )
            return
          channel.postMessage({ received: data.state })
          channel.close()
          pending.current = null
          setWaiting(false)
          setCanRecheck(false)
          setManualUrl('')
          if (direct ? reply.result !== 'linked' : reply.error || !reply.code) {
            const denied = direct ? reply.result === 'denied' : reply.error === 'access_denied'
            setError(
              denied
                ? 'Bạn đã từ chối cấp quyền. Có thể liên kết lại sau.'
                : 'Không thể liên kết Google. Vui lòng thử lại.',
            )
            return
          }
          setBusy(true)
          try {
            if (!direct)
              await client.sync.linkGoogle({
                authorizationCode: reply.code,
                redirectUri,
                state: data.state,
              })
            if (current === attempt.current) await recheckLink()
          } catch (err) {
            setError(isProblem(err) ? message(err) : 'Kiểm tra lại hồ sơ trước khi liên kết lại.')
            setCanRecheck(true)
          } finally {
            setBusy(false)
          }
        }
      }
      setWaiting(typeof BroadcastChannel !== 'undefined')
      setCanRecheck(direct)
      if (tab) tab.location.replace(data.url)
      else setManualUrl(url.href)
    } catch (err) {
      tab?.close()
      pending.current?.close()
      pending.current = null
      setWaiting(false)
      setCanRecheck(false)
      setError(
        isProblem(err)
          ? message(err)
          : err instanceof Error
            ? err.message
            : 'Chưa thể tạo đường dẫn liên kết Google.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function recheckLink() {
    setBusy(true)
    setError('')
    setCanRecheck(true)
    try {
      const me = await refreshProfile()
      if (me?.daLienKetGoogle) {
        pending.current?.close()
        pending.current = null
        setCanRecheck(false)
        setWaiting(false)
        setManualUrl('')
        setNotice('Liên kết Google thành công.')
      } else setError('Chưa thấy trạng thái liên kết. Hoàn tất xác thực ở tab Google rồi thử lại.')
    } catch (err) {
      setError(isProblem(err) ? message(err) : 'Không thể kiểm tra trạng thái liên kết.')
    } finally {
      setBusy(false)
    }
  }

  async function unlinkLive() {
    setBusy(true)
    setError('')
    try {
      setNotice('')
      await client.sync.unlinkGoogle()
      await refreshProfile()
      setOpen(false)
    } catch (err) {
      setError(isProblem(err) ? message(err) : 'Không thể hủy liên kết Google.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h2>Google Calendar</h2>
      <p>
        {user.daLienKetGoogle
          ? (user.emailGoogle ?? 'Đã liên kết Google.')
          : 'Chưa liên kết tài khoản Google.'}
      </p>
      <Button
        ref={buttonRef}
        disabled={disabled}
        loading={busy}
        onClick={() => {
          setError('')
          if (mode === 'api' && !user.daLienKetGoogle) {
            void startLiveLink()
            return
          }
          setOpen(true)
        }}
      >
        {user.daLienKetGoogle ? 'Hủy liên kết' : 'Liên kết Google'}
      </Button>
      {notice && user.daLienKetGoogle && <p role="status">{notice}</p>}
      {manualUrl ? (
        <p role="status">
          Trình duyệt đã chặn cửa sổ.{' '}
          <a href={manualUrl} target="_blank" rel="noopener noreferrer">
            Mở Google để liên kết
          </a>
        </p>
      ) : (
        waiting && (
          <small role="status">
            Đang chờ xác thực Google. Nếu đã đóng cửa sổ, bạn có thể liên kết lại.
          </small>
        )
      )}
      {canRecheck && !waiting && !busy && !user.daLienKetGoogle && (
        <Button onClick={() => void recheckLink()}>Kiểm tra lại trạng thái</Button>
      )}
      {canRecheck && waiting && !user.daLienKetGoogle && (
        <details>
          <summary>Chưa nhận được kết quả?</summary>
          <Button disabled={busy} onClick={() => void recheckLink()}>
            Kiểm tra lại trạng thái
          </Button>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      {open &&
        (user.daLienKetGoogle ? (
          <Confirm
            title="Hủy liên kết Google?"
            label="Xác nhận"
            accept={() => (mode === 'api' ? void unlinkLive() : void mockLink(false))}
            close={() => setOpen(false)}
          />
        ) : (
          <Dialog label="Liên kết Google" onClose={() => setOpen(false)}>
            <p>Đây là mô phỏng cấp quyền cho {user.email}. Không gửi dữ liệu đến Google.</p>
            <div className={css.actions}>
              <Button
                onClick={() => {
                  setOpen(false)
                  setError('Bạn đã từ chối cấp quyền. Có thể liên kết lại sau.')
                }}
              >
                Từ chối
              </Button>
              <Button primary onClick={() => void mockLink(true)}>
                Cho phép
              </Button>
            </div>
          </Dialog>
        ))}
    </>
  )
}

type SyncPanelProps = {
  target: string
  busy: boolean
  last?: SyncResultDto
  error: string
  displayRows: EventDto[]
  loadingRows: boolean
  rowsError: string
  retryRows: () => void
  googleButton: Ref<HTMLButtonElement>
}
export default function SyncPanel({
  target,
  busy,
  last,
  error,
  displayRows,
  loadingRows,
  rowsError,
  retryRows,
  googleButton,
}: SyncPanelProps) {
  return (
    <div className={css.columns}>
      <section>
        <GoogleLink buttonRef={googleButton} disabled={busy} />
        <h2 aria-live="polite">Lịch đồng bộ · {target}</h2>
        {busy && <p role="status">Đang đồng bộ…</p>}
        {error && <p role="alert">{error}</p>}
        {!busy &&
          !error &&
          (last ? (
            <div key={last.thoiDiemDongBo} role="status">
              <h2>{last.trangThai === 'HoanTat' ? 'Hoàn tất' : 'Chưa hoàn tất'}</h2>
              <small>
                Lần thử ·{' '}
                {new Date(last.thoiDiemDongBo).toLocaleString('vi-VN', {
                  timeZone: 'Asia/Ho_Chi_Minh',
                })}
              </small>
              <p>
                Đẩy lên {last.soSuKienDayLen} · Kéo về {last.soSuKienKeoVe}
              </p>
              <p>
                Lỗi {last.soLoi} · Chờ đối soát {last.soChoDoiSoat}
              </p>
              {last.trangThai === 'ChuaHoanTat' && (
                <p>
                  Lịch đã lưu trong ứng dụng. Kiểm tra kết nối và thử lại để đồng bộ phần còn thiếu.
                </p>
              )}
            </div>
          ) : (
            <small>Chưa có lần đồng bộ nào.</small>
          ))}
      </section>
      <section>
        <h2>Trạng thái sự kiện</h2>
        {rowsError && (
          <div role="alert">
            <p>{rowsError}</p>
            <Button disabled={busy} onClick={retryRows}>
              Tải lại sự kiện
            </Button>
          </div>
        )}
        {loadingRows && <p role="status">Đang tải…</p>}
        {!loadingRows && !rowsError && !displayRows.length && <p>Lịch này chưa có sự kiện.</p>}
        {!loadingRows &&
          displayRows.map((e) => (
            <div key={e.maSuKien} className={css.row}>
              <span>{e.tieuDe}</span>
              <small>
                {labels[busy && e.trangThaiDongBo !== 'DaDongBo' ? 'ChoDongBo' : e.trangThaiDongBo]}
              </small>
            </div>
          ))}
      </section>
    </div>
  )
}
