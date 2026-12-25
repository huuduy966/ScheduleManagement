import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  addDays,
  addMonths,
  addYears,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfWeek,
} from 'date-fns'
import { ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { Button } from '../../components/ui/Controls'
import { Modal } from '../../components/ui/Feedback'
import { clock, dayKey, localParts, monthDays } from './calendarDates'
import { scheduleValue, type ScheduleKind } from './scheduleValues'
import css from './schedulePicker.module.css'

type Props = {
  label: string
  kind: ScheduleKind
  value: string
  close: () => void
  choose: (value: string) => void
}

const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const months = Array.from({ length: 12 }, (_, index) => index)
const monday = { weekStartsOn: 1 } as const

export function SchedulePicker({ label, kind, value, close, choose }: Props) {
  const selected = scheduleValue(value, kind)
  const now = localParts(new Date())

  return (
    <Modal label={label} className={css.picker} onClose={close}>
      <div className={css.body}>
        <header className={css.header}>
          <h2>{label}</h2>
          <button type="button" className={css.icon} aria-label="Đóng bộ chọn" onClick={close}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        {kind === 'time' ? (
          <TimeOptions
            selected={selected ?? now.time.slice(0, 5)}
            choose={choose}
            clear={!!value}
          />
        ) : (
          <CalendarOptions
            monthOnly={kind === 'month'}
            today={parseISO(now.day)}
            selected={selected ? parseISO(selected) : undefined}
            choose={choose}
            clear={!!value}
          />
        )}
      </div>
    </Modal>
  )
}

function CalendarOptions({
  monthOnly,
  today,
  selected,
  choose,
  clear,
}: {
  monthOnly: boolean
  today: Date
  selected?: Date
  choose: (value: string) => void
  clear: boolean
}) {
  const [cursor, setCursor] = useState(selected ?? today)
  const [showMonths, setShowMonths] = useState(monthOnly)
  const grid = useRef<HTMLDivElement>(null)
  const heading = showMonths ? String(cursor.getFullYear()) : format(cursor, "'Tháng' M, yyyy")

  function focusCell() {
    requestAnimationFrame(() =>
      grid.current?.querySelector<HTMLButtonElement>('[data-initial]')?.focus(),
    )
  }

  function switchView() {
    setShowMonths((current) => !current)
    focusCell()
  }

  function move(event: KeyboardEvent<HTMLButtonElement>, day: Date) {
    const positions: Record<string, number> = showMonths
      ? { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }
      : { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    let next: Date
    if (event.key in positions) {
      next = (showMonths ? addMonths : addDays)(day, positions[event.key])
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
      next = (showMonths ? addYears : addMonths)(day, event.key === 'PageUp' ? -1 : 1)
    } else if (!showMonths && (event.key === 'Home' || event.key === 'End')) {
      next = (event.key === 'Home' ? startOfWeek : endOfWeek)(day, monday)
    } else {
      return
    }
    event.preventDefault()
    setCursor(next)
    focusCell()
  }

  const unit = showMonths ? 'năm' : 'tháng'
  const step = showMonths ? addYears : addMonths
  return (
    <>
      <div className={css.period}>
        <button
          type="button"
          className={css.icon}
          aria-label={unit + ' trước'}
          onClick={() => setCursor(step(cursor, -1))}
        >
          <ChevronLeft size={19} aria-hidden="true" />
        </button>
        {monthOnly ? (
          <strong aria-live="polite">{heading}</strong>
        ) : (
          <button
            type="button"
            className={css.periodTitle}
            aria-label={(showMonths ? 'Về lưới ngày, ' : 'Đổi tháng và năm, ') + heading}
            onClick={switchView}
          >
            <span aria-live="polite">{heading}</span>
            <ChevronDown size={15} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          className={css.icon}
          aria-label={unit + ' sau'}
          onClick={() => setCursor(step(cursor, 1))}
        >
          <ChevronRight size={19} aria-hidden="true" />
        </button>
      </div>
      <div
        ref={grid}
        className={showMonths ? css.months : css.days}
        role="group"
        aria-label={heading}
      >
        {!showMonths &&
          weekdays.map((day) => (
            <span key={day} className={css.weekday}>
              {day}
            </span>
          ))}
        {showMonths
          ? months.map((month) => {
              const date = addMonths(cursor, month - cursor.getMonth())
              const active = month === cursor.getMonth()
              return (
                <button
                  type="button"
                  key={month}
                  tabIndex={active ? 0 : -1}
                  data-initial={active || undefined}
                  aria-label={format(date, "'Tháng' M 'năm' yyyy")}
                  aria-current={isSameMonth(today, date) ? 'date' : undefined}
                  aria-pressed={!!selected && isSameMonth(selected, date)}
                  onKeyDown={(event) => move(event, date)}
                  onClick={() => {
                    if (monthOnly) choose(format(date, 'yyyy-MM'))
                    else {
                      setCursor(date)
                      switchView()
                    }
                  }}
                >
                  Tháng {month + 1}
                </button>
              )
            })
          : monthDays(cursor).map((day) => {
              const key = dayKey(day)
              const active = isSameDay(cursor, day)
              return (
                <button
                  type="button"
                  key={key}
                  tabIndex={active ? 0 : -1}
                  data-initial={active || undefined}
                  data-outside={!isSameMonth(cursor, day)}
                  aria-label={format(day, 'dd/MM/yyyy')}
                  aria-current={isSameDay(today, day) ? 'date' : undefined}
                  aria-pressed={!!selected && isSameDay(selected, day)}
                  onKeyDown={(event) => move(event, day)}
                  onClick={() => choose(key)}
                >
                  {day.getDate()}
                </button>
              )
            })}
      </div>
      <footer className={css.footer}>
        <Button disabled={!clear} onClick={() => choose('')}>
          Xóa lựa chọn
        </Button>
        <Button
          primary
          onClick={() => choose(monthOnly ? format(today, 'yyyy-MM') : dayKey(today))}
        >
          {monthOnly ? 'Tháng này' : 'Hôm nay'}
        </Button>
      </footer>
    </>
  )
}

function TimeOptions({
  selected,
  choose,
  clear,
}: {
  selected: string
  choose: (value: string) => void
  clear: boolean
}) {
  const [hours, minutes] = selected.split(':').map(Number)
  const [hour, setHour] = useState(hours)
  const [minute, setMinute] = useState(minutes)
  const selection = clock(hour * 60 + minute)
  return (
    <>
      <output className={css.timePreview} aria-live="polite">
        {selection}
      </output>
      <div className={css.timeColumns}>
        <TimeColumn label="Giờ" count={24} value={hour} change={setHour} initial />
        <TimeColumn label="Phút" count={60} value={minute} change={setMinute} />
      </div>
      <footer className={css.footer}>
        <Button disabled={!clear} onClick={() => choose('')}>
          Xóa lựa chọn
        </Button>
        <Button primary onClick={() => choose(selection)}>
          Áp dụng
        </Button>
      </footer>
    </>
  )
}

function TimeColumn({
  label,
  count,
  value,
  change,
  initial = false,
}: {
  label: string
  count: number
  value: number
  change: (value: number) => void
  initial?: boolean
}) {
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const selected = list.current?.querySelector<HTMLElement>('[aria-pressed=true]')
    selected?.scrollIntoView({ block: 'nearest' })
  }, [value])
  return (
    <div className={css.timeColumn}>
      <strong>{label}</strong>
      <div ref={list} role="group" aria-label={label}>
        {Array.from({ length: count }, (_, option) => (
          <button
            type="button"
            key={option}
            tabIndex={option === value ? 0 : -1}
            data-initial={(initial && option === value) || undefined}
            aria-pressed={option === value}
            onClick={() => change(option)}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
              event.preventDefault()
              const next = (option + (event.key === 'ArrowUp' ? -1 : 1) + count) % count
              change(next)
              requestAnimationFrame(() =>
                list.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus(),
              )
            }}
          >
            {String(option).padStart(2, '0')}
          </button>
        ))}
      </div>
    </div>
  )
}
