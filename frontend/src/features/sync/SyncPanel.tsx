import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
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

const OAUTH_STORAGE_KEY = 'astral.googleOAuth'
const OAUTH_DONE_PREFIX = 'astral.googleOAuth.done.'

export function GoogleLink() {
  const { client, mode, user, refresh, refreshProfile } = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [pendingExternal, setPendingExternal] = useState(false)
  const [error, setError] = useState('')
  const handledRef = useRef<string | null>(null)

  // Xử lý callback OAuth (?code=...&state=... hoặc ?error=...) ở chế độ api — chỉ đổi mã đúng 1 lần.
  useEffect(() => {
    if (mode !== 'api') return
    const params = new URLSearchParams(location.search)
    const oauthError = params.get('error')
    const code = params.get('code')
    const state = params.get('state')

    if (oauthError) {
      setError('Bạn đã từ chối cấp quyền. Có thể liên kết lại sau.')
      navigate(location.pathname, { replace: true })
      return
    }
    if (!code || !state) return
    if (handledRef.current === state || sessionStorage.getItem(OAUTH_DONE_PREFIX + state)) {
      navigate(location.pathname, { replace: true })
      return
    }
    handledRef.current = state
    sessionStorage.setItem(OAUTH_DONE_PREFIX + state, '1')

    let redirectUri = window.location.origin + location.pathname
    try {
      const saved = JSON.parse(sessionStorage.getItem(OAUTH_STORAGE_KEY) || 'null') as {
        state?: string
        redirectUri?: string
      } | null
      if (saved?.redirectUri) redirectUri = saved.redirectUri
    } catch {
      /* Dùng origin + pathname hiện tại. */
    }
    sessionStorage.removeItem(OAUTH_STORAGE_KEY)
    navigate(location.pathname, { replace: true })

    setBusy(true)
    setError('')
    client.sync
      .linkGoogle({ authorizationCode: code, redirectUri, state })
      .then(() => refreshProfile())
      .catch((err) => {
        setError(
          isProblem(err)
            ? message(err)
            : err instanceof Error
              ? err.message
              : 'Không thể liên kết tài khoản Google.',
        )
      })
      .finally(() => setBusy(false))
  }, [mode, location.search, location.pathname, navigate, client, refreshProfile])

  if (!user) return null

  async function mockLink(on: boolean) {
    if (on) await client.sync.linkGoogle({ authorizationCode: 'mock', redirectUri: '', state: '' })
    else await client.sync.unlinkGoogle()
    refresh()
    setOpen(false)
  }

  async function startLiveLink() {
    setBusy(true)
    setError('')
    try {
      const data = await client.sync.getGoogleUrl()
      const redirectUri =
        new URL(data.url).searchParams.get('redirect_uri') ||
        window.location.origin + location.pathname
      // Nếu backend tự nhận callback (/api/auth/google/callback), mở tab mới để giữ JWT trong bộ nhớ.
      if (new URL(redirectUri).pathname.endsWith('/auth/google/callback')) {
        window.open(data.url, '_blank', 'noopener,noreferrer')
        setPendingExternal(true)
        return
      }
      sessionStorage.setItem(OAUTH_STORAGE_KEY, JSON.stringify({ state: data.state, redirectUri }))
      window.location.assign(data.url)
    } catch (err) {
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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const loadRows = useCallback(async () => {
    if (mode !== 'api') return
    setLoadingRows(true)
    try {
      const now = new Date()
      const range = {
        from: addDays(now, -30).toISOString(),
        to: addDays(now, 60).toISOString(),
      }
      const data = await client.events.list(range, group ?? undefined)
      setRows(data)
    } catch (err) {
      setRows([])
      setError(
        isProblem(err)
          ? message(err)
          : err instanceof Error
            ? err.message
            : 'Không thể tải trạng thái sự kiện.',
      )
    } finally {
      setLoadingRows(false)
    }
  }, [client, mode, group])

  useEffect(() => {
    void loadRows()
  }, [loadRows])

  if (!user) return null

  const displayRows =
    mode === 'mock' ? (client.mockDb?.syncRows(id, group) ?? []) : rows
  const last =
    mode === 'mock'
      ? client.mockSync?.last(user, group)
      : liveResults.get(group)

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
