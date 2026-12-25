import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Workspace, css } from '../components/layout/Workspace'
import { Button, Input } from '../components/ui/Controls'
import { useSession } from '../features/auth/SessionProvider'
export default function LoginPage({ register = false }: { register?: boolean }) {
  const { auth, switchUser } = useSession()
  const { state } = useLocation()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const title = register ? 'Đăng ký' : 'Đăng nhập'
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const email = String(data.get('email')),
      matKhau = String(data.get('password'))
    try {
      if (register) {
        auth.register({ email, matKhau, hoTen: String(data.get('name')) })
        navigate('/login', { replace: true, state: { ...state, email } })
      } else {
        switchUser(auth.login({ email, matKhau }).maND)
        navigate(state?.from || '/', { replace: true })
      }
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <Workspace title={title} guest>
      <section>
        <p>Chỉ dùng thông tin mẫu. Tài khoản tự tạo sẽ mất khi tải lại trang.</p>
        <form className={css.form} onSubmit={submit}>
          {register && <Input label="Họ và tên" name="name" />}
          <Input label="Email" name="email" type="email" defaultValue={state?.email} />
          <Input
            label="Mật khẩu"
            name="password"
            type="password"
            autoComplete={register ? 'new-password' : 'current-password'}
          />
          {error && <p role="alert">{error}</p>}
          <Button primary type="submit">
            {title}
          </Button>
        </form>
        {!register && <small>Thử với 101@example.test · Astral123</small>}
        <Link to={register ? '/login' : '/register'} state={state}>
          {register ? 'Đăng nhập' : 'Đăng ký'}
        </Link>
      </section>
    </Workspace>
  )
}
