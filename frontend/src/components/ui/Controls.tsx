import { useId, type ReactNode, type ComponentProps } from 'react'
import { Check } from 'lucide-react'
import css from './ui.module.css'

type ButtonProps = ComponentProps<'button'> & { loading?: boolean; primary?: boolean }
export function Button({
  primary,
  children,
  loading,
  disabled,
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`${css.button} ${primary ? css.primary : ''} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading}
      {...props}
    >
      {loading ? 'Đang lưu…' : children}
    </button>
  )
}

export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className={css.tooltip}>
      {children}
      <span role="tooltip">{label}</span>
    </span>
  )
}
export function IconButton({
  label,
  children,
  className = '',
  ...props
}: ComponentProps<'button'> & { label: string }) {
  return (
    <Tooltip label={label}>
      <button type="button" aria-label={label} className={css.icon + ' ' + className} {...props}>
        {children}
      </button>
    </Tooltip>
  )
}

type Field = { label: string; error?: string }
export function Input({
  label,
  error,
  id,
  trailing,
  ...props
}: Field & ComponentProps<'input'> & { trailing?: ReactNode }) {
  const generated = useId()
  const key = id ?? generated
  const input = (
    <input
      id={key}
      {...props}
      aria-invalid={!!error}
      aria-describedby={error ? key + '-error' : props['aria-describedby']}
    />
  )
  return (
    <div className={css.field}>
      <label htmlFor={key}>{label}</label>
      {trailing ? <div className={css.fieldControls}>{input}{trailing}</div> : input}
      {error && (
        <span id={key + '-error'} role="alert">
          {error}
        </span>
      )}
    </div>
  )
}
export function Select({ label, ...props }: ComponentProps<'select'> & { label: string }) {
  return (
    <label className={css.field}>
      {label}
      <select {...props} />
    </label>
  )
}
export function Checkbox({ label, ...props }: ComponentProps<'input'> & { label: string }) {
  return (
    <label className={css.check}>
      <input {...props} type="checkbox" />
      <span>
        <Check size={13} aria-hidden />
      </span>
      {label}
    </label>
  )
}
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly T[]
  onChange: (v: T) => void
}) {
  return (
    <div role="group" aria-label={label} className={css.segment}>
      {options.map((o) => (
        <button type="button" key={o} aria-pressed={o === value} onClick={() => onChange(o)}>
          {o}
        </button>
      ))}
    </div>
  )
}
