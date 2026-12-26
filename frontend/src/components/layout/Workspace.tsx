import { createPortal } from 'react-dom'
import { useShell } from './AppShell'
import { type ReactNode, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Toolbar } from './Toolbar'
import { Orbit } from 'lucide-react'
import { getDataSource } from '../../services'
import { Button } from '../ui/Controls'
import { Dialog } from '../ui/Feedback'
import { ThemeToggle } from '../ui/ThemeToggle'
import css from './workspace.module.css'
export { css }
type WorkspaceProps = {
  title: string
  children: ReactNode
  guest?: boolean
  action?: ReactNode
  tools?: ReactNode
  toolbar?: ReactNode
}
export function Workspace({ title, children, guest, action, tools, toolbar }: WorkspaceProps) {
  const { pathname } = useLocation()
  const fallback = useLoadState()
  if (!guest)
    return (
      <Page title={title} action={!fallback && action} tools={!fallback && tools} toolbar={toolbar}>
        {fallback ?? children}
      </Page>
    )
  return (
    <div className={css.sky}>
      <header>
        <Link to="/" className={css.brand}>
          <Orbit /> Astral
        </Link>
        <ThemeToggle />
      </header>
      <main key={pathname} className={css.guest}>
        <div className={css.hero}>
          <small>{getDataSource() === 'api' ? 'ASTRAL' : 'ASTRAL　 /　 DỮ LIỆU MẪU'}</small>
          <h1>{title}</h1>
          <i aria-hidden />
        </div>
        {fallback ?? children}
      </main>
    </div>
  )
}
function Page({ title, action, tools, toolbar, children }: WorkspaceProps) {
  const shell = useShell()
  return (
    <>
      <Toolbar title={title}>
        {toolbar}
        {!shell.open && action}
      </Toolbar>
      {shell.open && shell.action && action && createPortal(action, shell.action)}
      {shell.open && shell.tools && tools && createPortal(tools, shell.tools)}
      <div className={css.content}>
        <div className={css.body}>{children}</div>
      </div>
    </>
  )
}
function useLoadState() {
  const [state, set] = useState(navigator.onLine ? 'loading' : 'error')
  useEffect(() => {
    const offline = () => set('error')
    window.addEventListener('offline', offline)
    const timer = setTimeout(() => set((prev) => (prev === 'loading' ? 'ready' : prev)), 120)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('offline', offline)
    }
  }, [])
  if (state === 'loading') return <p role="status">Đang tải…</p>
  if (state === 'error')
    return (
      <section role="alert">
        Mất kết nối. Kiểm tra mạng rồi thử lại.
        <Button
          onClick={() => {
            if (navigator.onLine) set('ready')
          }}
        >
          Thử lại
        </Button>
      </section>
    )
  return null
}
export function Confirm({
  title,
  close,
  accept,
  label = 'Xác nhận xóa',
}: {
  title: string
  close: () => void
  accept: () => void
  label?: string
}) {
  return (
    <Dialog label={title} onClose={close}>
      <div className={css.actions}>
        <Button data-initial onClick={close}>
          Hủy
        </Button>
        <Button
          primary
          onClick={() => {
            accept()
            close()
          }}
        >
          {label}
        </Button>
      </div>
    </Dialog>
  )
}
