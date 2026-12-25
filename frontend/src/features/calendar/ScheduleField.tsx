import { useState } from 'react'
import { CalendarDays, Clock3 } from 'lucide-react'
import { Input } from '../../components/ui/Controls'
import { SchedulePicker } from './SchedulePicker'
import { displayScheduleValue, scheduleValue, type ScheduleKind } from './scheduleValues'
import css from './schedulePicker.module.css'

type Props = {
  kind: ScheduleKind
  label: string
  name?: string
  value: string
  error?: string
  onChange: (value: string) => void
}

const placeholders = { date: 'dd/mm/yyyy', month: 'mm/yyyy', time: 'hh:mm' }

export function ScheduleField({ kind, label, name, value, error, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const Icon = kind === 'time' ? Clock3 : CalendarDays
  const pickerLabel = 'Chọn ' + label.toLocaleLowerCase('vi')
  const invalid = value.trim() && !scheduleValue(value, kind)
  const formatError = !editing && invalid ? 'Nhập theo dạng ' + placeholders[kind] + '.' : undefined

  return (
    <>
      <Input
        label={label}
        name={name}
        value={editing ? value : displayScheduleValue(value, kind)}
        error={error ?? formatError}
        placeholder={placeholders[kind]}
        autoComplete="off"
        spellCheck={false}
        onBlur={() => setEditing(false)}
        onChange={(event) => {
          setEditing(true)
          onChange(event.target.value)
        }}
        aria-keyshortcuts="Alt+ArrowDown"
        onKeyDown={(event) => {
          if (event.altKey && event.key === 'ArrowDown') {
            event.preventDefault()
            setOpen(true)
          }
        }}
        trailing={
          <button
            type="button"
            className={css.trigger}
            aria-label={pickerLabel}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <Icon size={17} aria-hidden="true" />
          </button>
        }
      />
      {open && (
        <SchedulePicker
          label={pickerLabel}
          kind={kind}
          value={value}
          close={() => setOpen(false)}
          choose={(next) => {
            onChange(next)
            setEditing(false)
            setOpen(false)
          }}
        />
      )}
    </>
  )
}
