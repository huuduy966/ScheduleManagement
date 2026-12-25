import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Users } from 'lucide-react'
import { Button, Checkbox } from '../components/ui/Controls'
import { Toast } from '../components/ui/Feedback'
import { Workspace, Confirm, css } from '../components/layout/Workspace'
import SharingForm from '../features/groups/SharingForm'
import MemberList from '../features/groups/MemberList'
import { isProblem, message } from '../services/eventService'
import { useSession } from '../features/auth/SessionProvider'

export default function GroupsPage() {
  const { maNhom } = useParams()
  const navigate = useNavigate()
  const { client, groups, refreshGroups } = useSession()
  const group = groups.find((g) => g.maNhom === Number(maNhom))
  const [editing, setEditing] = useState(false)
  const [remove, setRemove] = useState(false)
  const [pendingSharing, setPendingSharing] = useState<boolean | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(client.mode === 'api')

  useEffect(() => {
    let active = true
    if (client.mode !== 'api') {
      setLoading(false)
      return
    }
    refreshGroups()
      .then(() => {
        if (active) setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setLoading(false)
        setError(isProblem(err) ? message(err) : 'Không thể tải danh sách nhóm.')
      })
    return () => {
      active = false
    }
  }, [client.mode, refreshGroups])

  return (
    <Workspace title={group?.tenNhom ?? 'Nhóm của tôi'}>
      {error && <p role="alert">{error}</p>}
      {!maNhom ? (
        <>
          <div className={css.actions}>
            <Button primary disabled={loading} onClick={() => setEditing(true)}>
              <Users size={16} />
              Tạo nhóm
            </Button>
          </div>
          {loading && <p role="status">Đang tải danh sách nhóm…</p>}
          {!loading && !groups.length && <section>Bạn chưa tham gia nhóm nào.</section>}
          <div className={css.cards}>
            {groups.map((g) => (
              <article key={g.maNhom}>
                <small>
                  {g.laTruongNhom ? 'Trưởng nhóm' : 'Thành viên'} · {g.soThanhVien} người
                </small>
                <h2>
                  <Link to={'/groups/' + g.maNhom}>{g.tenNhom}</Link>
                </h2>
                <p>{g.moLichChung ? 'Đang mở lịch chung' : 'Đã tắt lịch chung'}</p>
              </article>
            ))}
          </div>
        </>
      ) : (
        <>
          <Link to="/groups">← Tất cả nhóm</Link>
          {loading ? (
            <p role="status">Đang tải thông tin nhóm…</p>
          ) : !group ? (
            <section role="alert">Nhóm không tồn tại hoặc bạn không còn quyền truy cập.</section>
          ) : (
            <div className={css.columns}>
              <section>
                <h2>{group.soThanhVien} thành viên</h2>
                {group.laTruongNhom ? (
                  <>
                    <Checkbox
                      label="Mở lịch chung"
                      checked={pendingSharing ?? group.moLichChung}
                      onChange={async () => {
                        if (pendingSharing !== null) return
                        const next = !group.moLichChung
                        setPendingSharing(next)
                        setError('')
                        try {
                          await client.groups.updateSharing(group.maNhom, {
                            moLichChung: next,
                          })
                          await refreshGroups()
                          setNotice(next ? 'Đã mở lịch chung.' : 'Đã tắt lịch chung.')
                        } catch (err) {
                          setError(isProblem(err) ? message(err) : 'Không thể đổi chia sẻ.')
                        } finally {
                          setPendingSharing(null)
                        }
                      }}
                    />
                    <small>Tắt lịch chung vẫn giữ quyền xem từng sự kiện đã cấp riêng.</small>
                    <div className={css.actions}>
                      <Button onClick={() => setEditing(true)}>Đổi tên</Button>
                      <Button onClick={() => setRemove(true)}>Xóa nhóm</Button>
                    </div>
                  </>
                ) : (
                  <p>
                    Bạn là thành viên. Chỉ trưởng nhóm được quản lý và xem danh sách thành viên.
                  </p>
                )}
              </section>
              {group.laTruongNhom && <MemberList group={group.maNhom} onNotice={setNotice} />}
            </div>
          )}
        </>
      )}
      {editing && <SharingForm group={group} close={() => setEditing(false)} saved={setNotice} />}
      {remove && group && (
        <Confirm
          title={'Xóa nhóm “' + group.tenNhom + '” và lịch nhóm?'}
          close={() => setRemove(false)}
          accept={async () => {
            try {
              await client.groups.remove(group.maNhom)
              await refreshGroups()
              navigate('/groups', { replace: true })
            } catch (err) {
              setError(isProblem(err) ? message(err) : 'Không thể xóa nhóm.')
            }
          }}
        />
      )}
      {notice && <Toast key={notice} message={notice} />}
    </Workspace>
  )
}
