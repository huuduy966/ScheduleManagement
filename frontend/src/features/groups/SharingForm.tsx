import { useState } from 'react'
import { uncertain, useSaveCheck } from '../useSaveCheck'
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
  const { client, refreshGroups, groups } = useSession()
  const [open, setOpen] = useState(group?.moLichChung ?? false)
  const { error, setError, busy, setBusy, check, recheck } = useSaveCheck()
  return (
    <Dialog label={group ? 'Đổi tên' : 'Tạo nhóm'} onClose={() => !busy && close()}>
      <form
        className={css.form}
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          if (recheck) return recheck()
          const tenNhom = String(new FormData(e.currentTarget).get('name') ?? '')
          setBusy(true)
          setError('')
          let written = false
          function finish() {
            saved?.(group ? 'Đã cập nhật nhóm.' : 'Đã tạo nhóm.')
            close()
          }
          async function reconcile() {
            const rows = await refreshGroups()
            const found =
              written ||
              rows.some(
                (g) =>
                  g.laTruongNhom &&
                  g.tenNhom === tenNhom.trim() &&
                  g.moLichChung === open &&
                  !groups.some((old) => old.maNhom === g.maNhom),
              )
            if (found) finish()
            return found
          }
          try {
            if (group) await client.groups.update(group.maNhom, { tenNhom, moLichChung: open })
            else await client.groups.create({ tenNhom, moLichChung: open })
            written = true
            await refreshGroups()
            finish()
          } catch (err) {
            if (group && isProblem(err) && (err.status === 403 || err.status === 404)) {
              await refreshGroups().catch(() => {})
            }
            if (written || (!group && client.mode === 'api' && uncertain(err))) {
              await check(reconcile)
              return
            }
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
        <Input
          disabled={busy || !!recheck}
          data-initial
          label="Tên nhóm"
          name="name"
          defaultValue={group?.tenNhom}
        />
        <Checkbox
          disabled={busy || !!recheck}
          label="Mở lịch chung"
          checked={open}
          onChange={() => setOpen(!open)}
        />
        {error && <p role="alert">{error}</p>}
        <Button primary type="submit" loading={busy}>
          {recheck ? 'Kiểm tra lại' : 'Lưu nhóm'}
        </Button>
      </form>
    </Dialog>
  )
}
