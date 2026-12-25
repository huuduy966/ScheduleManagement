import { useState } from 'react'
import { Button, Checkbox, Input } from '../../components/ui/Controls'
import { Dialog } from '../../components/ui/Feedback'
import { css } from '../../components/layout/Workspace'
import type { GroupDto } from '../../types/group'
import { useSession } from '../auth/SessionProvider'
export default function SharingForm({ group, close }: { group?: GroupDto; close: () => void }) {
  const { id, db } = useSession()
  const [open, setOpen] = useState(group?.moLichChung ?? false)
  const [error, setError] = useState('')
  return (
    <Dialog label={group ? 'Đổi tên' : 'Tạo nhóm'} onClose={close}>
      <form
        className={css.form}
        onSubmit={(e) => {
          e.preventDefault()
          try {
            db.teams.save(
              id,
              String(new FormData(e.currentTarget).get('name')),
              open,
              group?.maNhom,
            )
            close()
          } catch (err) {
            setError((err as Error).message)
          }
        }}
      >
        <Input data-initial label="Tên nhóm" name="name" defaultValue={group?.tenNhom} />
        <Checkbox label="Mở lịch chung" checked={open} onChange={() => setOpen(!open)} />
        {error && <p role="alert">{error}</p>}
        <Button primary type="submit">
          Lưu nhóm
        </Button>
      </form>
    </Dialog>
  )
}
