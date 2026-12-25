import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Users } from 'lucide-react'
import { Button, Checkbox } from '../components/ui/Controls'
import { Workspace, Confirm, css } from '../components/layout/Workspace'
import SharingForm from '../features/groups/SharingForm'
import MemberList from '../features/groups/MemberList'
import { useSession } from '../features/auth/SessionProvider'
export default function GroupsPage() {
  const { maNhom } = useParams()
  const navigate = useNavigate()
  const { db, id, refresh } = useSession()
  const groups = db.teams.list(id)
  const group = groups.find((g) => g.maNhom === Number(maNhom))
  const [editing, setEditing] = useState(false)
  const [remove, setRemove] = useState(false)
  return (
    <Workspace title={group?.tenNhom ?? 'Nhóm của tôi'}>
      {!maNhom ? (
        <>
          <div className={css.actions}>
            <Button primary onClick={() => setEditing(true)}>
              <Users size={16} />
              Tạo nhóm
            </Button>
          </div>
          {!groups.length && <section>Bạn chưa tham gia nhóm nào.</section>}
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
                      checked={group.moLichChung}
                      onChange={() => {
                        db.teams.share(id, group.maNhom, !group.moLichChung)
                        refresh()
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
              {group.laTruongNhom && <MemberList group={group.maNhom} />}
            </div>
          )}
        </>
      )}
      {editing && <SharingForm group={group} close={() => setEditing(false)} />}
      {remove && group && (
        <Confirm
          title={'Xóa nhóm “' + group.tenNhom + '” và lịch nhóm?'}
          close={() => setRemove(false)}
          accept={() => {
            db.teams.remove(id, group.maNhom)
            navigate('/groups', { replace: true })
          }}
        />
      )}
    </Workspace>
  )
}
