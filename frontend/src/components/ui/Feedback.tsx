import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Undo2, X } from 'lucide-react'
import { Button, IconButton } from './Controls'
import css from './ui.module.css'
import { followAnchor, closeDetail } from './dialogMotion'

type ModalProps = {
  children: ReactNode
  onClose: () => void
  label: string
  className?: string
  enter?: 'create' | 'detail'
}
// Chỉ gắn khi mở. Dialog gốc giới hạn tương tác với phần còn lại của trang.
export function Modal({ children, label, className, onClose, enter }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const element = ref.current!
    const previous = document.activeElement
    element.showModal()
    const stop = enter && followAnchor(element, previous)
    element.querySelector<HTMLElement>('[data-initial]')?.focus()
    return () => {
      stop?.()
      element.close()
      // Đợi cả hai lớp gỡ xong khi xác nhận bỏ nháp đóng luôn form.
      queueMicrotask(() => {
        if (previous instanceof HTMLElement && previous.isConnected)
          previous.focus({ preventScroll: true })
        // Nút mở có thể đã bị gỡ hoặc thu gọn khi đổi kích thước.
        if (document.activeElement === document.body && !document.querySelector('dialog[open]'))
          document
            .querySelector<HTMLElement>('[data-focus-fallback]')
            ?.focus({ preventScroll: true })
      })
    }
  }, [enter])
  return (
    <dialog
      data-enter={enter}
      aria-label={label}
      ref={ref}
      className={className ?? css.dialog}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      onKeyDown={(e) => {
        if (
          e.key !== 'Tab' ||
          (e.target instanceof Element && e.target.closest('dialog') !== e.currentTarget)
        )
          return
        const all = e.currentTarget.querySelectorAll<HTMLElement>(
          'button:enabled,input:enabled,select:enabled,textarea:enabled,a[href]',
        )
        const first = all[0],
          last = all[all.length - 1]
        if (e.shiftKey && e.target === first) {
          e.preventDefault()
          last?.focus()
        }
        if (!e.shiftKey && e.target === last) {
          e.preventDefault()
          first?.focus()
        }
      }}
    >
      {children}
    </dialog>
  )
}
export function Dialog({ label, onClose, children, enter }: ModalProps) {
  const body = useRef<HTMLDivElement>(null)
  function dismiss() {
    const dialog = body.current?.closest('dialog')
    if (dialog && enter === 'detail') closeDetail(dialog, onClose)
    else onClose()
  }
  return (
    <Modal label={label} onClose={dismiss} enter={enter}>
      <div className={css.body} ref={body}>
        <h2>{label}</h2>
        {children}
        <div className={css.dismiss}>
          <IconButton label="Đóng" onClick={dismiss}>
            <X size={18} />
          </IconButton>
        </div>
      </div>
    </Modal>
  )
}
export function Popover({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  function position() {
    const p = panel.current!,
      r = trigger.current!.getBoundingClientRect()
    const left = Math.min(innerWidth - p.offsetWidth - 8, r.left)
    const top =
      r.bottom + p.offsetHeight + 8 > innerHeight ? r.top - p.offsetHeight - 6 : r.bottom + 6
    p.style.left = Math.max(8, left) + 'px'
    p.style.top = Math.max(8, Math.min(top, innerHeight - p.offsetHeight - 8)) + 'px'
  }
  useEffect(() => {
    const update = () => {
      if (panel.current?.matches(':popover-open')) position()
    }
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [])
  return (
    <>
      <Button ref={trigger} popoverTarget={id}>
        {label}
      </Button>
      <div
        ref={panel}
        popover="auto"
        id={id}
        className={css.popup}
        role="dialog"
        aria-label={label}
        onToggle={(e) => {
          if (e.newState === 'open') {
            position()
            panel.current?.querySelector('button')?.focus()
          }
        }}
      >
        {children}
        <IconButton
          label="Đóng"
          onClick={() => {
            panel.current?.hidePopover()
            trigger.current?.focus()
          }}
        >
          <X size={18} />
        </IconButton>
      </div>
    </>
  )
}
type ToastProps = { message: string; undo?: () => void; pending?: boolean; failed?: boolean }
export function Toast({ message, undo, pending, failed }: ToastProps) {
  const [visible, setVisible] = useState(true)
  const [paused, setPaused] = useState(false)
  const duration = undo ? 4400 : 3500
  useEffect(() => {
    if (paused || pending) return
    const timer = setTimeout(() => setVisible(false), duration)
    return () => clearTimeout(timer)
  }, [duration, paused, pending])
  return visible ? (
    <div
      role={failed ? 'alert' : 'status'}
      className={css.toast}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={(e) => setPaused(e.currentTarget.contains(document.activeElement))}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span>{message}</span>
      {undo && (
        <button type="button" aria-keyshortcuts="Control+z Meta+z" onClick={undo}>
          <Undo2 size={16} aria-hidden />
          Hoàn tác
        </button>
      )}
    </div>
  ) : null
}
export function LoadState({
  state,
  retry,
}: {
  state: 'Đang tải' | 'Trống' | 'Lỗi mạng' | 'Xong'
  retry: () => void
}) {
  if (state === 'Lỗi mạng')
    return (
      <div role="alert">
        Mất kết nối. <Button onClick={retry}>Thử lại</Button>
      </div>
    )
  return (
    <p role="status">
      {state === 'Trống'
        ? 'Chưa có sự kiện trong kỳ này.'
        : state === 'Xong'
          ? 'Đã tải lại'
          : 'Đang tải lịch…'}
    </p>
  )
}
