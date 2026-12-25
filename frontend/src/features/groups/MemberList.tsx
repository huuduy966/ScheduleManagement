import { useState } from 'react'
import { Button, Input } from '../../components/ui/Controls'
import { Confirm, css } from '../../components/layout/Workspace'
import { useSession } from '../auth/SessionProvider'
export default function MemberList({ group }: { group: number }) {
  const { db, id, auth, refresh } = useSession()
  const [remove, setRemove] = useState<number>()
  const [error, setError] = useState('')
  const members = db.teams.members(id, group)
  return (
    <section>
      <h2>Thành viên</h2>
      <small>Bạn là trưởng nhóm. Thêm bằng email hoặc mã người dùng.</small>
      <form
        className={css.form}
        onSubmit={(e) => {
          e.preventDefault()
          const fields = new FormData(e.currentTarget)
          const email = String(fields.get('email')).trim()
          const code = String(fields.get('code')).trim()
          try {
            db.teams.add(
              id,
              group,
              { email: email || undefined, maND: code ? Number(code) : undefined },
              auth.users,
            )
            e.currentTarget.reset()
            setError('')
            refresh()
          } catch (err) {
            setError((err as Error).message)
          }
        }}
      >
        <Input label="Email" name="email" type="email" />
        <Input label="Mã người dùng" name="code" inputMode="numeric" />
        {error && <p role="alert">{error}</p>}
        <Button primary type="submit">
          Thêm thành viên
        </Button>
      </form>
      {members.length === 0 && <p>Chưa có thành viên khác.</p>}
      {members.map((n) => (
        <div className={css.row} key={n}>
          <span>{auth.users.find((u) => u.maND === n)?.email}</span>
          <Button onClick={() => setRemove(n)}>Gỡ {n}</Button>
        </div>
      ))}
      {remove && (
        <Confirm
          title={'Gỡ thành viên ' + remove + ' khỏi nhóm?'}
          close={() => setRemove(undefined)}
          accept={() => {
            db.teams.kick(id, group, remove)
            refresh()
          }}
        />
      )}
    </section>
  )
}
