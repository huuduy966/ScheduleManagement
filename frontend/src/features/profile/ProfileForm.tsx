import { type Ref, useState } from 'react'
import { css } from '../../components/layout/Workspace'
import { Button, Input } from '../../components/ui/Controls'
import { isProblem, message } from '../../services/eventService'
import { useSession } from '../auth/SessionProvider'

export default function ProfileForm({ nameRef }: { nameRef: Ref<HTMLInputElement> }) {
  const { user, updateProfile } = useSession()
  const [change, setChange] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  if (!user) return null
  return (
    <section>
      <h2>Thông tin cá nhân</h2>
      <form
        className={css.form}
        onChange={() => setDone(false)}
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          const data = new FormData(e.currentTarget)
          const hoTen = String(data.get('name') ?? '')
          const pair = change
            ? {
                matKhauCu: String(data.get('old') ?? ''),
                matKhauMoi: String(data.get('next') ?? ''),
              }
            : undefined
          if (pair && (!pair.matKhauCu || !pair.matKhauMoi)) {
            setError('Nhập đủ mật khẩu cũ và mới.')
            return
          }
          setBusy(true)
          setError('')
          try {
            await updateProfile({ hoTen, ...pair })
            setDone(true)
            setChange(false)
          } catch (err) {
            setError(
              isProblem(err)
                ? message(err)
                : err instanceof Error
                  ? err.message
                  : 'Không thể cập nhật hồ sơ.',
            )
          } finally {
            setBusy(false)
          }
        }}
      >
        <Input ref={nameRef} label="Họ và tên" name="name" defaultValue={user.hoTen} />
        <Button
          aria-expanded={change}
          onClick={() => {
            setChange(!change)
            setError('')
            setDone(false)
          }}
        >
          {change ? 'Bỏ đổi mật khẩu' : 'Đổi mật khẩu'}
        </Button>
        {change && (
          <>
            <Input label="Mật khẩu cũ" name="old" type="password" />
            <Input label="Mật khẩu mới" name="next" type="password" />
          </>
        )}
        {error && <p role="alert">{error}</p>}
        {done && <p role="status">Đã cập nhật hồ sơ.</p>}
        <Button primary type="submit" loading={busy}>
          Lưu hồ sơ
        </Button>
      </form>
    </section>
  )
}
