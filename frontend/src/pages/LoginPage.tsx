import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Workspace, css } from '../components/layout/Workspace'
import { Button, Input } from '../components/ui/Controls'
import { isProblem, message } from '../services/eventService'
import { useSession } from '../features/auth/SessionProvider'

export default function LoginPage({ register = false }: { register?: boolean }) {
  const { mode, expiredMessage, login, register: signUp } = useSession()
  const { state } = useLocation()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const title = register ? 'Đăng ký' : 'Đăng nhập'

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const data = new FormData(e.currentTarget)
    const email = String(data.get('email') ?? '')
    const matKhau = String(data.get('password') ?? '')
    const hoTen = String(data.get('name') ?? '')
    setBusy(true)
    setError('')
    try {
      if (register) {
        await signUp({ email, matKhau, hoTen })
        navigate('/login', { replace: true, state: { ...state, email } })
      } else {
        await login({ email, matKhau })
        navigate(state?.from || '/', { replace: true })
      }
    } catch (err) {
      if (!isProblem(err)) {
        setError(err instanceof Error ? err.message : 'Không thể xử lý yêu cầu.')
      } else if (register && err.status === 400) {
        const passwordLength = Array.from(matKhau).length
        if (passwordLength < 8 || passwordLength > 100) {
          setError('Mật khẩu phải có từ 8 đến 100 ký tự.')
        } else if (!hoTen.trim() || Array.from(hoTen.trim()).length > 255) {
          setError('Vui lòng nhập họ và tên, tối đa 255 ký tự.')
        } else {
          setError('Vui lòng nhập địa chỉ email hợp lệ.')
        }
      } else {
        setError(
          !register && err.status === 401 ? 'Tài khoản hoặc mật khẩu không đúng.' : message(err),
        )
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Workspace title={title} guest>
      <section>
        {mode === 'mock' && (
          <p>Chỉ dùng thông tin mẫu. Tài khoản tự tạo sẽ mất khi tải lại trang.</p>
        )}
        {!register && expiredMessage && !error && <p role="alert">{expiredMessage}</p>}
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
          <Button primary type="submit" loading={busy}>
            {title}
          </Button>
        </form>
        {!register && mode === 'mock' && <small>Thử với 101@example.test · Astral123</small>}
        <Link to={register ? '/login' : '/register'} state={state}>
          {register ? 'Đăng nhập' : 'Đăng ký'}
        </Link>
      </section>
    </Workspace>
  )
}
