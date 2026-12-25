import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button, Select } from '../../components/ui/Controls'
import { Dialog } from '../../components/ui/Feedback'
import { Confirm, css } from '../../components/layout/Workspace'
import { useSession } from '../auth/SessionProvider'
import { labels } from './labels'
export function GoogleLink() {
  const { sync, user, refresh } = useSession()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  function link(on: boolean) {
    sync.link(user, on)
    refresh()
    setOpen(false)
  }
  return (
    <>
      <h2>Google Calendar</h2>
      <p>{user.emailGoogle ?? 'Chưa liên kết tài khoản Google.'}</p>
      <Button
        onClick={() => {
          setOpen(true)
          setError('')
        }}
      >
        {user.daLienKetGoogle ? 'Hủy liên kết' : 'Liên kết Google'}
      </Button>
      {error && <p role="alert">{error}</p>}
      {open &&
        (user.daLienKetGoogle ? (
          <Confirm
            title="Hủy liên kết Google?"
            label="Xác nhận"
            accept={() => link(false)}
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
              <Button primary onClick={() => link(true)}>
                Cho phép
              </Button>
            </div>
          </Dialog>
        ))}
    </>
  )
}
export default function SyncPanel() {
  const { db, id, user, sync, refresh } = useSession()
  const [group, setGroup] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const rows = db.syncRows(id, group)
  const last = sync.last(user, group)
  async function run() {
    setBusy(true)
    setError('')
    try {
      await new Promise((resolve) => setTimeout(resolve, 650))
      sync.run(user, group)
      refresh()
    } catch (err) {
      setError((err as Error).message)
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
          onChange={(e) => setGroup(Number(e.target.value) || null)}
        >
          <option value="">Cá nhân</option>
          {db.teams
            .list(id)
            .filter((g) => g.laTruongNhom)
            .map((g) => (
              <option key={g.maNhom} value={g.maNhom}>
                {g.tenNhom}
              </option>
            ))}
        </Select>
        {user.daLienKetGoogle && (
          <Button primary disabled={busy} onClick={run}>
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
        {!rows.length && <p>Lịch này chưa có sự kiện.</p>}
        {rows.map((e) => (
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
