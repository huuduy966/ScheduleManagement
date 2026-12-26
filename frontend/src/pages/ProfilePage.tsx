import { useRef } from 'react'
import { UserRound, Link2 } from 'lucide-react'
import { useShell } from '../components/layout/AppShell'
import styles from '../components/layout/context.module.css'
import { useNavigate } from 'react-router'
import { Workspace, css } from '../components/layout/Workspace'
import { Button } from '../components/ui/Controls'
import { useSession } from '../features/auth/SessionProvider'
import ProfileForm from '../features/profile/ProfileForm'
import { GoogleLink } from '../features/sync/SyncPanel'

export default function ProfilePage() {
  const { logout, user } = useSession()
  const { focusControl } = useShell()
  const name = useRef<HTMLInputElement>(null)
  const google = useRef<HTMLButtonElement>(null)
  const navigate = useNavigate()
  if (!user) return null
  const tools = (
    <div className={styles.panel}>
      <h2>Trong hồ sơ</h2>
      <button className={styles.item} onClick={() => focusControl(name.current)}>
        <UserRound size={16} />
        Thông tin cá nhân
      </button>
      <button className={styles.item} onClick={() => focusControl(google.current)}>
        <Link2 size={16} />
        Kết nối Google
      </button>
    </div>
  )
  return (
    <Workspace title="Hồ sơ" tools={tools}>
      <div className={css.columns}>
        <ProfileForm nameRef={name} />
        <section>
          <h2>{user.hoTen}</h2>
          <p>
            {user.email} · #{user.maND}
          </p>
          <GoogleLink buttonRef={google} />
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
