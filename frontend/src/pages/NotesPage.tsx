import { useState } from 'react'
import { PenLine } from 'lucide-react'
import { Workspace, Confirm, css } from '../components/layout/Workspace'
import { Button, Input } from '../components/ui/Controls'
import { Toast } from '../components/ui/Feedback'
import NoteEditor from '../features/notes/NoteEditor'
import { useSession } from '../features/auth/SessionProvider'
import type { NoteDto } from '../types/note'
export default function NotesPage() {
  const { notes, db, id } = useSession()
  const [query, setQuery] = useState('')
  const [edit, setEdit] = useState<NoteDto | 'new'>()
  const [remove, setRemove] = useState<NoteDto>()
  const [notice, setNotice] = useState('')
  const events = new Map(db.readable(id).map((e) => [e.maSuKien, e.tieuDe]))
  const groups = new Map(db.teams.list(id).map((g) => [g.maNhom, g.tenNhom]))
  const result = notes
    .list(id)
    .filter((n) =>
      (n.noiDung + ' ' + (events.get(n.maSuKien ?? 0) ?? ''))
        .toLocaleLowerCase('vi')
        .includes(query.trim().toLocaleLowerCase('vi')),
    )
  return (
    <Workspace title="Ghi chú">
      <section>
        <Input
          label="Tìm ghi chú"
          placeholder="Nội dung hoặc tên sự kiện"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className={css.actions}>
          <Button
            primary
            onClick={() => {
              setNotice('')
              setEdit('new')
            }}
          >
            <PenLine size={16} />
            Viết ghi chú
          </Button>
        </div>
      </section>
      {!result.length && (
        <section>
          {query
            ? 'Không tìm thấy ghi chú.'
            : 'Chưa có ghi chú. Viết vài dòng cho lịch trình của bạn.'}
        </section>
      )}
      <div className={css.cards}>
        {result.map((n) => {
          const [label, ...lines] = n.noiDung.split('\n')
          return (
            <article key={n.maGhiChu}>
              <small>{events.get(n.maSuKien ?? 0) ?? groups.get(n.maNhom ?? 0) ?? 'Độc lập'}</small>
              <h2>{label}</h2>
              <p style={{ whiteSpace: 'pre-wrap' }}>{lines.join('\n')}</p>
              {notes.editable(id, n) && (
                <div className={css.actions}>
                  <Button
                    onClick={() => {
                      setNotice('')
                      setEdit(n)
                    }}
                  >
                    Chỉnh sửa
                  </Button>
                  <Button
                    onClick={() => {
                      setNotice('')
                      setRemove(n)
                    }}
                  >
                    Xóa
                  </Button>
                </div>
              )}
            </article>
          )
        })}
      </div>
      {edit && (
        <NoteEditor
          note={edit === 'new' ? undefined : edit}
          close={() => setEdit(undefined)}
          done={() => {
            setEdit(undefined)
            setNotice('Đã lưu ghi chú.')
          }}
        />
      )}
      {remove && (
        <Confirm
          title={'Xóa ghi chú “' + remove.noiDung.split('\n')[0].slice(0, 50) + '”?'}
          close={() => setRemove(undefined)}
          accept={() => {
            notes.change(id, remove.maGhiChu)
            setNotice('Đã xóa ghi chú.')
          }}
        />
      )}
      {notice && <Toast message={notice} />}
    </Workspace>
  )
}
