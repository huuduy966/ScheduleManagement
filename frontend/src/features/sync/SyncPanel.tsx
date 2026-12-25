import { useCallback, useEffect, useRef, useState } from 'react'
import { googleChannel } from './GoogleCallback'
import { addDays } from 'date-fns'
import { RefreshCw } from 'lucide-react'
import { Button, Select } from '../../components/ui/Controls'
import { Dialog } from '../../components/ui/Feedback'
import { Confirm, css } from '../../components/layout/Workspace'
import { isProblem, message } from '../../services/eventService'
import type { EventDto } from '../../types/event'
import type { SyncResultDto } from '../../types/sync'
import { useSession } from '../auth/SessionProvider'
import { labels } from './labels'

export function GoogleLink() {
  const { client, mode, user, refresh, refreshProfile } = useSession()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [pendingExternal, setPendingExternal] = useState(false)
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
    // Mở ngay trong lần bấm để trình duyệt không chặn sau khi đợi API.
    const tab = window.open('about:blank', '_blank')
    if (!tab) {
      setError('Cho phép mở tab mới để liên kết Google.')
      return
    }
    tab.opener = null
    const current = ++attempt.current
    pending.current?.close()
    setPendingExternal(false)
    setWaiting(false)
    setBusy(true)
    setError('')
    try {
      const data = await client.sync.getGoogleUrl()
      if (current !== attempt.current) {
        tab.close()
        return
      }
      const url = new URL(data.url)
      const redirectUri = url.searchParams.get('redirect_uri')
      if (!redirectUri || !data.state || url.searchParams.get('state') !== data.state)
        throw Error('Đường dẫn liên kết không hợp lệ.')
      const redirect = new URL(redirectUri)
      if (redirect.pathname.endsWith('/auth/google/callback')) {
        setPendingExternal(true)
      } else {
        if (
          redirect.origin !== window.location.origin ||
          !['/sync', '/profile'].includes(redirect.pathname)
        )
          throw Error('Địa chỉ nhận kết quả Google không khớp với tab Astral.')
        const channel = googleChannel(data.state)
        pending.current = channel
        setWaiting(true)
        channel.onmessage = async ({ data: reply }) => {
          if (
            channel !== pending.current ||
            reply?.state !== data.state ||
            reply.path !== redirect.pathname
          )
            return
          pending.current = null
          channel.close()
          setWaiting(false)
          if (reply.error || !reply.code) {
            setError('Bạn đã từ chối cấp quyền. Có thể liên kết lại sau.')
            return
          }
          setBusy(true)
          try {
            await client.sync.linkGoogle({
              authorizationCode: reply.code,
              redirectUri,
              state: data.state,
            })
            await refreshProfile()
          } catch (err) {
            setError(isProblem(err) ? message(err) : 'Kiểm tra lại hồ sơ trước khi liên kết lại.')
          } finally {
            setBusy(false)
          }
        }
      }
      tab.location.replace(data.url)
    } catch (err) {
      tab.close()
      pending.current?.close()
      setWaiting(false)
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
    try {
      const me = await refreshProfile()
      if (me?.daLienKetGoogle) setPendingExternal(false)
      else setError('Chưa thấy trạng thái liên kết. Hoàn tất xác thực ở tab Google rồi thử lại.')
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
      <p>{user.emailGoogle ?? 'Chưa liên kết tài khoản Google.'}</p>
      <Button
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
      {waiting && (
        <small role="status">
          Đang chờ xác thực ở tab Google. Nếu đã đóng tab đó, bấm liên kết lại.
        </small>
      )}
      {pendingExternal && !user.daLienKetGoogle && (
        <div role="status">
          <small>
            Đã mở trang xác thực Google ở tab mới. Sau khi thấy trạng thái đã liên kết, bấm kiểm tra
            lại.
          </small>
          <div className={css.actions}>
            <Button disabled={busy} onClick={() => void recheckLink()}>
              Kiểm tra lại trạng thái
            </Button>
          </div>
        </div>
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

export default function SyncPanel() {
  const { client, mode, id, user, groups, refresh } = useSession()
  const [group, setGroup] = useState<number | null>(null)
  const [rows, setRows] = useState<EventDto[]>([])
  const [liveResults, setLiveResults] = useState<Map<number | null, SyncResultDto>>(new Map())
  const [loadingRows, setLoadingRows] = useState(mode === 'api')
  const lastRequest = useRef<symbol | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const loadRows = useCallback(async () => {
    if (mode !== 'api') return
    const request = Symbol()
    lastRequest.current = request
    setLoadingRows(true)
    try {
      const now = new Date()
      const range = {
        from: addDays(now, -30).toISOString(),
        to: addDays(now, 60).toISOString(),
      }
      const data = await client.events.list(range, group ?? undefined)
      if (request === lastRequest.current) setRows(data)
    } catch (err) {
      if (request !== lastRequest.current) return
      setRows([])
      setError(
        isProblem(err)
          ? message(err)
          : err instanceof Error
            ? err.message
            : 'Không thể tải trạng thái sự kiện.',
      )
    } finally {
      if (request === lastRequest.current) setLoadingRows(false)
    }
  }, [client, mode, group])

  useEffect(() => {
    void loadRows()
    return () => {
      lastRequest.current = null
    }
  }, [loadRows])

  if (!user) return null

  const displayRows = mode === 'mock' ? (client.mockDb?.syncRows(id, group) ?? []) : rows
  const last = mode === 'mock' ? client.mockSync?.last(user, group) : liveResults.get(group)

  async function run() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (mode === 'mock') {
        await new Promise((resolve) => setTimeout(resolve, 650))
        await client.sync.sync({ huongDongBo: 'HaiChieu', maNhom: group })
        refresh()
      } else {
        const result = await client.sync.sync({ huongDongBo: 'HaiChieu', maNhom: group })
        setLiveResults((prev) => {
          const next = new Map(prev)
          next.set(group, result)
          return next
        })
        await loadRows()
      }
    } catch (err) {
      setError(
        isProblem(err)
          ? message(err)
          : err instanceof Error
            ? err.message
            : 'Không thể đồng bộ Google Calendar.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={css.columns}>
      <section>
        <GoogleLink />
        <Select
          label="Lịch đồng bộ"
          disabled={busy}
          value={group ?? ''}
          onChange={(e) => {
            setError('')
            setGroup(Number(e.target.value) || null)
          }}
        >
          <option value="">Cá nhân</option>
          {groups
            .filter((g) => g.laTruongNhom)
            .map((g) => (
              <option key={g.maNhom} value={g.maNhom}>
                {g.tenNhom}
              </option>
            ))}
        </Select>
        {(user.daLienKetGoogle || mode === 'api') && (
          <Button primary disabled={busy} onClick={() => void run()}>
            <RefreshCw size={16} />
            {busy
              ? 'Đang đồng bộ…'
              : last?.trangThai === 'ChuaHoanTat'
                ? 'Thử lại'
                : 'Đồng bộ ngay'}
          </Button>
        )}
        {error && <p role="alert">{error}</p>}
        {last ? (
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
        )}
      </section>
      <section>
        <h2>Trạng thái sự kiện</h2>
        {loadingRows && <p role="status">Đang tải…</p>}
        {!loadingRows && !displayRows.length && <p>Lịch này chưa có sự kiện.</p>}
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
