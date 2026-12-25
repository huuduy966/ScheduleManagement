import { useState } from 'react'
import { css } from '../../components/layout/Workspace'
import { Button, Input } from '../../components/ui/Controls'
import { useSession } from '../auth/SessionProvider'
export default function ProfileForm() {
  const { user, auth, refresh } = useSession()
  const [change, setChange] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  return (
    <section>
      <h2>Thông tin cá nhân</h2>
      <form
        className={css.form}
        onChange={() => setDone(false)}
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          const hoTen = String(data.get('name'))
          try {
            const pair = change
              ? { matKhauCu: String(data.get('old')), matKhauMoi: String(data.get('next')) }
              : undefined
            if (pair && (!pair.matKhauCu || !pair.matKhauMoi))
              throw Error('Nhập đủ mật khẩu cũ và mới.')
            auth.update(user, { hoTen, ...pair })
            refresh()
            setError('')
            setDone(true)
            setChange(false)
          } catch (err) {
            setError((err as Error).message)
          }
        }}
      >
        <Input label="Họ và tên" name="name" defaultValue={user.hoTen} />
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
        <Button primary type="submit">
          Lưu hồ sơ
        </Button>
      </form>
    </section>
  )
}
