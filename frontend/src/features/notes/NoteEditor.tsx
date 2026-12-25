import { useState } from 'react'
import { uncertain, useSaveCheck } from '../useSaveCheck'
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
  existing,
  close,
  done,
}: {
  note?: NoteDto
  events: EventDto[]
  close: () => void
  existing: NoteDto[]
  done: (saved: NoteDto) => void
}) {
  const { client, groups, id } = useSession()
  const { error, setError, busy, setBusy, check, recheck } = useSaveCheck()
  const [text, setText] = useState(note?.noiDung ?? '')

  return (
    <Dialog label={note ? 'Chỉnh sửa ghi chú' : 'Viết ghi chú'} onClose={() => !busy && close()}>
      <form
        className={css.form}
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          if (recheck) return recheck()
          const data = new FormData(e.currentTarget)
          const maSuKien = Number(data.get('event')) || null
          const maNhom = Number(data.get('team')) || null
          setBusy(true)
          setError('')
          try {
            const saved = note
              ? await client.notes.update(note.maGhiChu, { noiDung: text })
              : await client.notes.create({ noiDung: text, maSuKien, maNhom })
            done(saved)
          } catch (err) {
            if (!note && client.mode === 'api' && uncertain(err)) {
              await check(async () => {
                const rows = await client.notes.list({
                  maSuKien: maSuKien ?? undefined,
                  maNhom: maNhom ?? undefined,
                })
                const match = rows.find(
                  (n) =>
                    n.maNguoiViet === id &&
                    n.maSuKien === maSuKien &&
                    n.maNhom === maNhom &&
                    n.noiDung === text.trim() &&
                    !existing.some((old) => old.maGhiChu === n.maGhiChu),
                )
                if (match) done(match)
                return !!match
              })
              return
            }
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
            disabled={busy || !!recheck}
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
            <Select disabled={busy || !!recheck} label="Sự kiện" name="event">
              <option value="">Không gắn</option>
              {events
                .filter(
                  (e) =>
                    client.mode === 'mock' ||
                    e.maNhom == null ||
                    groups.some((g) => g.maNhom === e.maNhom && g.laTruongNhom),
                )
                .map((e) => (
                  <option key={e.maSuKien} value={e.maSuKien}>
                    {e.tieuDe}
                  </option>
                ))}
            </Select>
            <Select disabled={busy || !!recheck} label="Nhóm" name="team">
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
            {recheck ? 'Kiểm tra lại' : 'Lưu ghi chú'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
