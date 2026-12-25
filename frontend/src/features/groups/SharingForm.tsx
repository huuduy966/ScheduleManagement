import { useState } from 'react'
import { Button, Checkbox, Input } from '../../components/ui/Controls'
import { Dialog } from '../../components/ui/Feedback'
import { css } from '../../components/layout/Workspace'
import { isProblem, message } from '../../services/eventService'
import type { GroupDto } from '../../types/group'
import { useSession } from '../auth/SessionProvider'

export default function SharingForm({
  group,
  close,
  saved,
}: {
  group?: GroupDto
  close: () => void
  saved?: (notice: string) => void
}) {
  const { client, refreshGroups } = useSession()
  const [open, setOpen] = useState(group?.moLichChung ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <Dialog label={group ? 'Đổi tên' : 'Tạo nhóm'} onClose={() => !busy && close()}>
      <form
        className={css.form}
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          const tenNhom = String(new FormData(e.currentTarget).get('name') ?? '')
          setBusy(true)
          setError('')
          try {
            if (group) await client.groups.update(group.maNhom, { tenNhom, moLichChung: open })
            else await client.groups.create({ tenNhom, moLichChung: open })
            await refreshGroups()
            saved?.(group ? 'Đã cập nhật nhóm.' : 'Đã tạo nhóm.')
            close()
          } catch (err) {
            setError(
              isProblem(err)
                ? message(err)
                : err instanceof Error
                  ? err.message
                  : 'Không thể lưu nhóm.',
            )
          } finally {
            setBusy(false)
          }
        }}
      >
        <Input data-initial label="Tên nhóm" name="name" defaultValue={group?.tenNhom} />
        <Checkbox label="Mở lịch chung" checked={open} onChange={() => setOpen(!open)} />
        {error && <p role="alert">{error}</p>}
        <Button primary type="submit" loading={busy}>
          Lưu nhóm
        </Button>
      </form>
    </Dialog>
  )
}
