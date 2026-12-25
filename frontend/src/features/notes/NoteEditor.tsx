import { useState } from 'react'
import { Dialog } from '../../components/ui/Feedback'
import { Button, Select } from '../../components/ui/Controls'
import { css } from '../../components/layout/Workspace'
import { isProblem, message } from '../../services/eventService'
import type { EventDto } from '../../types/event'
import type { NoteDto } from '../../types/note'
import { useSession } from '../auth/SessionProvider'

export default function NoteEditor({
  note,
  events,
  close,
  done,
}: {
  note?: NoteDto
  events: EventDto[]
  close: () => void
  done: () => void
}) {
  const { client, groups } = useSession()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState(note?.noiDung ?? '')

  return (
    <Dialog label={note ? 'Chỉnh sửa ghi chú' : 'Viết ghi chú'} onClose={() => !busy && close()}>
      <form
        className={css.form}
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          const data = new FormData(e.currentTarget)
          setBusy(true)
          setError('')
          try {
            if (note) await client.notes.update(note.maGhiChu, { noiDung: text })
            else
              await client.notes.create({
                noiDung: text,
                maSuKien: Number(data.get('event')) || null,
                maNhom: Number(data.get('team')) || null,
              })
            done()
          } catch (err) {
            setError(
              isProblem(err)
                ? message(err)
                : err instanceof Error
                  ? err.message
                  : 'Không thể lưu ghi chú.',
            )
          } finally {
            setBusy(false)
          }
        }}
      >
        <div>
          <label htmlFor="note-body">Nội dung</label>
          <textarea
            id="note-body"
            data-initial
            rows={5}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <small>{Array.from(text.trim()).length} / 2000</small>
        {!note && (
          <>
            <small>Để trống cả hai để ghi riêng, hoặc chọn một nơi gắn.</small>
            <Select label="Sự kiện" name="event">
              <option value="">Không gắn</option>
              {events.map((e) => (
                <option key={e.maSuKien} value={e.maSuKien}>
                  {e.tieuDe}
                </option>
              ))}
            </Select>
            <Select label="Nhóm" name="team">
              <option value="">Không gắn</option>
              {groups
                .filter((g) => g.laTruongNhom)
                .map((g) => (
                  <option key={g.maNhom} value={g.maNhom}>
                    {g.tenNhom}
                  </option>
                ))}
            </Select>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className={css.actions}>
          <Button disabled={busy} onClick={close}>
            Hủy
          </Button>
          <Button primary type="submit" loading={busy}>
            Lưu ghi chú
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
