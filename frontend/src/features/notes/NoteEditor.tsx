import { useState } from 'react'
import { Dialog } from '../../components/ui/Feedback'
import { Button, Select } from '../../components/ui/Controls'
import { css } from '../../components/layout/Workspace'
import type { NoteDto } from '../../types/note'
import { useSession } from '../auth/SessionProvider'
export default function NoteEditor({
  note,
  close,
  done,
}: {
  note?: NoteDto
  close: () => void
  done: () => void
}) {
  const { id, db, notes } = useSession()
  const [error, setError] = useState('')
  const [text, setText] = useState(note?.noiDung ?? '')
  return (
    <Dialog label={note ? 'Chỉnh sửa ghi chú' : 'Viết ghi chú'} onClose={close}>
      <form
        className={css.form}
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          try {
            if (note) notes.change(id, note.maGhiChu, text)
            else
              notes.create(id, {
                noiDung: text,
                maSuKien: Number(data.get('event')) || null,
                maNhom: Number(data.get('team')) || null,
              })
            done()
          } catch (err) {
            setError((err as Error).message)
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
              {db.readable(id).map((e) => (
                <option key={e.maSuKien} value={e.maSuKien}>
                  {e.tieuDe}
                </option>
              ))}
            </Select>
            <Select label="Nhóm" name="team">
              <option value="">Không gắn</option>
              {db.teams
                .list(id)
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
          <Button onClick={close}>Hủy</Button>
          <Button primary type="submit">
            Lưu ghi chú
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
