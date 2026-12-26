import { useCallback, useEffect, useState } from 'react'
import { Button, Input } from '../../components/ui/Controls'
import { Confirm, css } from '../../components/layout/Workspace'
import { isProblem, message } from '../../services/eventService'
import type { GroupMemberDto } from '../../types/group'
import { useSession } from '../auth/SessionProvider'

export default function MemberList({
  group,
  onNotice,
}: {
  group: number
  onNotice?: (text: string) => void
}) {
  const { client, refreshGroups } = useSession()
  const [members, setMembers] = useState<GroupMemberDto[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [remove, setRemove] = useState<number>()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  const loadMembers = useCallback(async () => {
    setLoading(true)
    try {
      const rows = await client.groups.listMembers(group)
      setMembers(rows)
      setError('')
    } catch (err) {
      setMembers([])
      if (isProblem(err) && (err.status === 403 || err.status === 404)) {
        await refreshGroups().catch(() => {})
      }
      setError(
        isProblem(err)
          ? message(err)
          : err instanceof Error
            ? err.message
            : 'Không thể tải danh sách thành viên.',
      )
    } finally {
      setLoading(false)
    }
  }, [client, group, refreshGroups])

  useEffect(() => {
    loadMembers()
  }, [loadMembers])

  return (
    <section>
      <h2>Thành viên</h2>
      <small>Bạn là trưởng nhóm. Thêm bằng email hoặc mã người dùng.</small>
      <form
        className={css.form}
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          const trimmedEmail = email.trim()
          const trimmedCode = code.trim()
          if ((trimmedEmail && trimmedCode) || (!trimmedEmail && !trimmedCode)) {
            setError('Nhập đúng một email hoặc mã người dùng.')
            return
          }
          setBusy(true)
          setError('')
          try {
            await client.groups.addMember(group, {
              email: trimmedEmail || undefined,
              maND: trimmedCode ? Number(trimmedCode) : undefined,
            })
            setEmail('')
            setCode('')
            await loadMembers()
            await refreshGroups()
            onNotice?.('Đã thêm thành viên.')
          } catch (err) {
            setError(
              isProblem(err)
                ? message(err)
                : err instanceof Error
                  ? err.message
                  : 'Không thể thêm thành viên.',
            )
          } finally {
            setBusy(false)
          }
        }}
      >
        <Input
          label="Email"
          name="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          label="Mã người dùng"
          name="code"
          inputMode="numeric"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        {error && <p role="alert">{error}</p>}
        <Button primary type="submit" loading={busy}>
          Thêm thành viên
        </Button>
      </form>
      {loading && <p role="status">Đang tải thành viên…</p>}
      {!loading && members.filter((m) => !m.laTruongNhom).length === 0 && (
        <p>Chưa có thành viên khác.</p>
      )}
      {!loading &&
        members.map((m) => (
          <div className={css.row} key={m.maND}>
            <span>{m.email}</span>
            {m.laTruongNhom ? (
              <small>Trưởng nhóm</small>
            ) : (
              <Button onClick={() => setRemove(m.maND)}>Gỡ {m.maND}</Button>
            )}
          </div>
        ))}
      {remove !== undefined && (
        <Confirm
          title={'Gỡ thành viên ' + remove + ' khỏi nhóm?'}
          close={() => setRemove(undefined)}
          accept={async () => {
            try {
              await client.groups.removeMember(group, remove)
              await loadMembers()
              await refreshGroups()
              onNotice?.('Đã gỡ thành viên.')
            } catch (err) {
              setError(
                isProblem(err)
                  ? message(err)
                  : err instanceof Error
                    ? err.message
                    : 'Không thể gỡ thành viên.',
              )
            }
          }}
        />
      )}
    </section>
  )
}
