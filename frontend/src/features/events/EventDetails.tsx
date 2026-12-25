import { ViewerDialog } from './ViewerPicker'
import { labels } from '../sync/labels'
import { useEffect, useRef, useState } from 'react'
import { CalendarDays, Clock3, Globe2 } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { Dialog } from '../../components/ui/Feedback'
import { Button } from '../../components/ui/Controls'
import { isProblem, message } from '../../services/eventService'
import { project, type CalendarItem } from '../calendar/calendarLayout'
import { timeLabel, type Calendar } from '../calendar/useCalendar'
import { EventForm, type Outcome } from './EventForm'
import css from './events.module.css'

type Props = { item: CalendarItem; calendar: Calendar; finish: Outcome; close: () => void }
export function EventDetails({ item, calendar: c, finish, close }: Props) {
  const [current, setCurrent] = useState<CalendarItem>()
  const [screen, setScreen] = useState<'details' | 'edit' | 'delete' | 'viewers'>('details')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const lock = useRef(false)
  const service = item.maNhom == null ? c.personal : c.groups
  const editable = c.canEdit(item)
  useEffect(() => {
    let active = true
    service
      .get(item.maSuKien)
      .then((dto) => {
        if (active) setCurrent(project(dto))
      })
      .catch((err) => {
        if (!active) return
        if (isProblem(err)) finish(message(err), err.status)
        else setFailed(true)
      })
    return () => {
      active = false
    }
  }, [item.maSuKien, service, attempt, finish])
  async function remove() {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try {
      await service.remove(item.maSuKien)
      finish('Đã xóa sự kiện.')
    } catch (err) {
      if (isProblem(err)) finish(message(err), err.status)
      else finish('Chưa rõ kết quả xóa. Kiểm tra lại lịch trước khi thử lại.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  if (!current)
    return (
      <Dialog label={item.tieuDe} onClose={close} enter="detail">
        {failed ? (
          <Button
            onClick={() => {
              setFailed(false)
              setAttempt((n) => n + 1)
            }}
          >
            Thử tải lại
          </Button>
        ) : (
          <p role="status">Đang tải…</p>
        )}
      </Dialog>
    )
  if (screen === 'viewers' && editable)
    return (
      <ViewerDialog
        calendar={c}
        item={current}
        finish={finish}
        close={() => setScreen('details')}
      />
    )
  if (screen === 'edit')
    return (
      <EventForm
        item={current}
        service={service}
        slot={{ date: current.date, start: 9 * 60 }}
        finish={finish}
        close={close}
      />
    )
  if (screen === 'delete')
    return (
      <Dialog
        label="Xóa sự kiện này?"
        onClose={() => {
          if (!busy) setScreen('details')
        }}
      >
        <p>Các ghi chú gắn với sự kiện cũng sẽ bị xóa. Bạn không thể hoàn tác.</p>
        <div className={css.actions}>
          <Button data-initial disabled={busy} onClick={() => setScreen('details')}>
            Giữ lại
          </Button>
          <Button className={css.danger} disabled={busy} onClick={remove}>
            Xóa sự kiện
          </Button>
        </div>
      </Dialog>
    )
  return (
    <Dialog label={current.tieuDe} onClose={close} enter="detail">
      <div className={css.details}>
        <div className={css.line}>
          <CalendarDays size={16} />
          {c.db.calendars(c.user).find((g) => g.maNhom === current.maNhom)?.name} ·{' '}
          {format(current.date, 'dd/MM/yyyy')}
          {current.from !== current.to && ' – ' + format(parseISO(current.to), 'dd/MM/yyyy')}
        </div>
        <div className={css.line}>
          <Clock3 size={16} />
          {timeLabel(current)}
          {!current.allDay && ' · GMT+7'}
        </div>
        <div className={css.line}>
          <Globe2 size={16} />
          {current.muiGio || 'Asia/Ho_Chi_Minh'}
        </div>
        {current.moTa && <p>{current.moTa}</p>}
        <small>{labels[current.trangThaiDongBo]}</small>
        {editable ? (
          <div className={css.actions}>
            <Button className={css.danger} onClick={() => setScreen('delete')}>
              Xóa
            </Button>
            {current.maNhom != null && (
              <Button onClick={() => setScreen('viewers')}>Người xem</Button>
            )}
            <Button primary onClick={() => setScreen('edit')}>
              Chỉnh sửa
            </Button>
          </div>
        ) : (
          <p>Chỉ xem</p>
        )}
      </div>
    </Dialog>
  )
}
