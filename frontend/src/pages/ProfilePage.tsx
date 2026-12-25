import { useNavigate } from 'react-router'
import { Workspace, css } from '../components/layout/Workspace'
import { Button } from '../components/ui/Controls'
import { useSession } from '../features/auth/SessionProvider'
import ProfileForm from '../features/profile/ProfileForm'
import { GoogleLink } from '../features/sync/SyncPanel'

export default function ProfilePage() {
  const { logout, user } = useSession()
  const navigate = useNavigate()
  if (!user) return null
  return (
    <Workspace title="Hồ sơ">
      <div className={css.columns}>
        <ProfileForm />
        <section>
          <h2>{user.hoTen}</h2>
          <p>
            {user.email} · #{user.maND}
          </p>
          <GoogleLink />
          <Button
            onClick={() => {
              logout()
              navigate('/login', { replace: true })
            }}
          >
            Đăng xuất
          </Button>
        </section>
      </div>
    </Workspace>
  )
}
