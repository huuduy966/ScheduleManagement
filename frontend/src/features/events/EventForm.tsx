import { ViewerPicker } from './ViewerPicker'
import type { Calendar } from '../calendar/useCalendar'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button, Checkbox, Input, Select } from '../../components/ui/Controls'
import { Dialog } from '../../components/ui/Feedback'
import { ScheduleField } from '../calendar/ScheduleField'
import { scheduleValue } from '../calendar/scheduleValues'
import { isProblem, message, type EventService } from '../../services/eventService'
import type { CalendarItem } from '../calendar/calendarLayout'
import type { GroupMemberDto } from '../../types/group'
import { initialDraft, toDraft, requestRange, type Slot } from './draft'
import { toCreateRequest, toUpdateRequest, type EventDraft } from './eventMapper'
import css from './events.module.css'

export type Outcome = (notice: string, status?: number) => void
type Props = {
  slot: Slot
  item?: CalendarItem
  calendar?: Calendar
  service: EventService
  finish: Outcome
  close: () => void
}
export function QuickCreate(props: Props) {
  return <EventForm {...props} quick />
}
export function EventForm({
  slot,
  item,
  service: primary,
  calendar,
  finish,
  close,
  quick = false,
}: Props & { quick?: boolean }) {
  const [initial] = useState(() => initialDraft(slot, item))
  const [form, setForm] = useState(initial)
  const service = form.maNhom != null && calendar ? calendar.groups : primary
  const choices = (calendar?.calendars ?? [{ maNhom: null, name: 'Cá nhân' }]).filter(
    (g) => g.maNhom == null || calendar?.canManage(g.maNhom),
  )
  const [full, setFull] = useState(!quick)
  const [members, setMembers] = useState<GroupMemberDto[]>([])
  useEffect(() => {
    if (!full || item || form.maNhom == null || !calendar) {
      setMembers([])
      return
    }
    let active = true
    calendar
      .listMembers(form.maNhom)
      .then((rows) => {
        if (active) setMembers(rows)
      })
      .catch(() => {
        if (active) setMembers([])
      })
    return () => {
      active = false
    }
  }, [full, item, form.maNhom, calendar])
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ field?: string; text: string }>()
  const [uncertain, setUncertain] = useState<EventDraft>()
  const lock = useRef(false)
  const ref = useRef<HTMLFormElement>(null)
  function cancel() {
    if (lock.current) return
    if (JSON.stringify(form) !== JSON.stringify(initial)) setConfirm(true)
    else close()
  }
  function report(err: unknown) {
    if (!isProblem(err)) {
      setError({ text: 'Mất kết nối. Kiểm tra lại lịch trước khi lưu.' })
      return
    }
    if ([401, 403, 404].includes(err.status)) {
      finish(message(err), err.status)
      return
    }
    const field =
      err.field ?? (err.status === 422 ? (form.allDay ? 'ngayKetThuc' : 'gioKetThuc') : undefined)
    setError({ text: err.field ? err.detail : message(err), field })
    requestAnimationFrame(() =>
      ref.current?.querySelector<HTMLElement>('[name="' + (field ?? 'tieuDe') + '"]')?.focus(),
    )
  }
  async function reconcile(data: EventDraft) {
    setUncertain(data)
    try {
      const rows = await service.list(requestRange(data))
      const match = rows.find(
        (e) =>
          (!item || e.maSuKien === item.maSuKien) &&
          e.tieuDe === data.tieuDe &&
          (data.moTa === undefined || data.moTa === e.moTa) &&
          (data.muiGio === undefined || data.muiGio === e.muiGio) &&
          (item != null || (data.maNhom ?? null) === (e.maNhom ?? null)) &&
          (data.ngayBatDau
            ? e.ngayBatDau === data.ngayBatDau && e.ngayKetThuc === data.ngayKetThuc
            : Date.parse(e.gioBatDau!) === Date.parse(data.gioBatDau!) &&
              Date.parse(e.gioKetThuc!) === Date.parse(data.gioKetThuc!)),
      )
      if (match) {
        finish('Đã tìm thấy sự kiện trùng thời gian và tiêu đề. Hãy kiểm tra lại lịch.')
        return
      }
      setUncertain(undefined)
      setError({ text: 'Chưa thấy thay đổi trên lịch. Kiểm tra lại trước khi lưu lần nữa.' })
    } catch (err) {
      report(err)
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError(undefined)
    try {
      if (uncertain) {
        await reconcile(uncertain)
        return
      }
      const draft = toDraft(form, item)
      const body = item ? toUpdateRequest(draft) : toCreateRequest(draft)
      try {
        if (item) await service.update(item.maSuKien, body)
        else await service.create(body)
        finish(item ? 'Đã cập nhật sự kiện.' : 'Đã tạo sự kiện.')
      } catch (err) {
        if (isProblem(err)) report(err)
        else await reconcile(body)
      }
    } catch (err) {
      report(err)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  function field(
    key: 'tieuDe' | 'ngayBatDau' | 'ngayKetThuc' | 'gioBatDau' | 'gioKetThuc' | 'muiGio',
  ) {
    return {
      name: key,
      value: form[key],
      error: error?.field === key ? error.text : undefined,
      onChange: (value: string) => {
        setError(undefined)
        setForm((current) => {
          if (key !== 'ngayBatDau') return { ...current, [key]: value }
          const start = scheduleValue(current.ngayBatDau, 'date')
          const sameDay =
            current.ngayBatDau === current.ngayKetThuc ||
            (start !== undefined && start === scheduleValue(current.ngayKetThuc, 'date'))
          return {
            ...current,
            ngayBatDau: value,
            ngayKetThuc: sameDay ? value : current.ngayKetThuc,
          }
        })
      },
    }
  }
  function bind(key: 'tieuDe' | 'muiGio') {
    const input = field(key)
    return {
      ...input,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => input.onChange(event.target.value),
    }
  }
  return (
    <Dialog
      enter={quick ? 'create' : undefined}
      label={item ? 'Chỉnh sửa sự kiện' : full ? 'Tạo sự kiện' : 'Tạo nhanh'}
      onClose={cancel}
    >
      <form ref={ref} onSubmit={submit} className={css.form} noValidate>
        <fieldset disabled={busy || !!uncertain}>
          <Input label="Tiêu đề" data-initial placeholder="Bạn muốn làm gì?" {...bind('tieuDe')} />
          <div className={css.inline}>
            <Checkbox
              label="Cả ngày"
              checked={form.allDay}
              onChange={() => {
                setError(undefined)
                setForm({ ...form, allDay: !form.allDay })
              }}
            />
            <small>{form.allDay ? 'Tính cả ngày cuối' : 'Giờ Việt Nam · GMT+7'}</small>
          </div>
          <div className={css.pair}>
            <ScheduleField label="Ngày bắt đầu" kind="date" {...field('ngayBatDau')} />
            <ScheduleField label="Ngày kết thúc" kind="date" {...field('ngayKetThuc')} />
          </div>
          {!form.allDay && (
            <div className={css.pair}>
              <ScheduleField label="Giờ bắt đầu" kind="time" {...field('gioBatDau')} />
              <ScheduleField label="Giờ kết thúc" kind="time" {...field('gioKetThuc')} />
            </div>
          )}
          {full && (
            <>
              {!item && choices.length > 1 && (
                <>
                  <Select
                    label="Lịch lưu sự kiện"
                    value={form.maNhom ?? ''}
                    onChange={(e) => {
                      setError(undefined)
                      setForm({
                        ...form,
                        maNhom: Number(e.target.value) || null,
                        cheDoXem: 'CongKhai',
                        danhSachNguoiXem: [],
                      })
                    }}
                  >
                    {choices.map((g) => (
                      <option key={g.name} value={g.maNhom ?? ''}>
                        {g.name}
                      </option>
                    ))}
                  </Select>
                  {form.maNhom != null && (
                    <ViewerPicker
                      mode={calendar?.mode}
                      members={members}
                      value={form}
                      change={(v) => {
                        setError(undefined)
                        setForm({ ...form, ...v })
                      }}
                    />
                  )}
                  {error?.field === 'viewers' && <p role="alert">{error.text}</p>}
                </>
              )}
              <label className={css.notes}>
                Mô tả
                <textarea
                  rows={2}
                  placeholder="Thêm thông tin nếu cần"
                  value={form.moTa}
                  onChange={(e) => setForm({ ...form, moTa: e.target.value })}
                />
              </label>
              <Input label="Múi giờ của sự kiện" {...bind('muiGio')} />
            </>
          )}
        </fieldset>
        {error && !error.field && <p role="alert">{error.text}</p>}
        <div className={css.actions}>
          {!full && <Button onClick={() => setFull(true)}>Thêm chi tiết</Button>}
          <Button onClick={cancel} disabled={busy}>
            Hủy
          </Button>
          <Button primary type="submit" loading={busy}>
            {uncertain ? 'Kiểm tra lại' : 'Lưu'}
          </Button>
        </div>
      </form>
      {confirm && (
        <Dialog label="Bỏ các thay đổi?" onClose={() => setConfirm(false)}>
          <p>Những gì bạn vừa nhập sẽ mất.</p>
          <div className={css.actions}>
            <Button onClick={close}>Bỏ bản nháp</Button>
            <Button primary data-initial onClick={() => setConfirm(false)}>
              Tiếp tục sửa
            </Button>
          </div>
        </Dialog>
      )}
    </Dialog>
  )
}
