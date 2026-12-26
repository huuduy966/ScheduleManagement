import { useEffect, useState } from 'react'
import { NavLink, Link, useNavigate, useParams } from 'react-router'
import { useShell } from '../components/layout/AppShell'
import styles from '../components/layout/context.module.css'
import { palette } from '../mocks/fixtures'
import { Users, Plus } from 'lucide-react'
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
  const { closeDrawer, open } = useShell()
  const [editing, setEditing] = useState<'create' | 'rename'>()
  const [retry, setRetry] = useState(0)
  const [loadError, setLoadError] = useState('')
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
    setLoading(true)
    setLoadError('')
    refreshGroups()
      .then(() => {
        if (active) setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setLoading(false)
        setLoadError(isProblem(err) ? message(err) : 'Không thể tải danh sách nhóm.')
      })
    return () => {
      active = false
    }
  }, [client.mode, refreshGroups, retry])

  function handleGroupError(err: unknown, fallback: string) {
    if (isProblem(err) && (err.status === 403 || err.status === 404)) {
      setRetry((n) => n + 1)
    }
    setError(isProblem(err) ? message(err) : fallback)
  }

  const ready = !loading && !loadError
  const action = (
    <Button
      primary
      disabled={!ready}
      onClick={() => {
        closeDrawer()
        setNotice('')
        setEditing('create')
      }}
    >
      <Plus size={16} />
      Tạo nhóm
    </Button>
  )
  const tools = (
    <div role="group" aria-label="Danh sách nhóm" className={styles.panel}>
      <h2>Danh sách nhóm</h2>
      <NavLink end to="/groups" className={styles.item} onClick={closeDrawer}>
        <Users size={16} />
        Tất cả nhóm
        {ready && (
          <span aria-hidden className={styles.count}>
            {groups.length}
          </span>
        )}
      </NavLink>
      {ready &&
        groups.map((g) => (
          <NavLink
            key={g.maNhom}
            end
            className={styles.item}
            to={'/groups/' + g.maNhom}
            onClick={closeDrawer}
            title={g.tenNhom}
          >
            <span aria-hidden className={styles.marker} data-color={palette(g.maNhom)} />
            <span className={styles.name}>{g.tenNhom}</span>
          </NavLink>
        ))}
    </div>
  )

  return (
    <Workspace
      title={ready && group ? group.tenNhom : 'Nhóm của tôi'}
      action={action}
      tools={tools}
    >
      {error && ready && group && <p role="alert">{error}</p>}
      {loadError ? (
        <p role="alert">
          {loadError} <Button onClick={() => setRetry((n) => n + 1)}>Thử lại</Button>
        </p>
      ) : loading ? (
        <p role="status">Đang tải danh sách nhóm…</p>
      ) : !maNhom ? (
        <>
          {!groups.length && (
            <div className={styles.empty}>
              <span>
                <Users size={26} />
              </span>
              <h2>Bạn chưa tham gia nhóm nào.</h2>
              <p>Chọn “Tạo nhóm” để bắt đầu.</p>
            </div>
          )}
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
          {!open && <Link to="/groups">← Tất cả nhóm</Link>}
          {!group ? (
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
                          handleGroupError(err, 'Không thể đổi chia sẻ.')
                        } finally {
                          setPendingSharing(null)
                        }
                      }}
                    />
                    <small>Tắt lịch chung vẫn giữ quyền xem từng sự kiện đã cấp riêng.</small>
                    <div className={css.actions}>
                      <Button
                        disabled={pendingSharing !== null}
                        onClick={() => setEditing('rename')}
                      >
                        Đổi tên
                      </Button>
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
      {(editing === 'create' || (editing === 'rename' && group?.laTruongNhom)) && (
        <SharingForm
          group={editing === 'rename' ? group : undefined}
          close={() => setEditing(undefined)}
          saved={setNotice}
        />
      )}
      {remove && group?.laTruongNhom && (
        <Confirm
          title={'Xóa nhóm “' + group.tenNhom + '” và lịch nhóm?'}
          close={() => setRemove(false)}
          accept={async () => {
            try {
              await client.groups.remove(group.maNhom)
              await refreshGroups()
              navigate('/groups', { replace: true })
            } catch (err) {
              handleGroupError(err, 'Không thể xóa nhóm.')
            }
          }}
        />
      )}
      {notice && <Toast key={notice} message={notice} />}
    </Workspace>
  )
}
