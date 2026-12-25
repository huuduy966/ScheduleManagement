import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { accounts } from '../../mocks/authService'
import { createMock } from '../../mocks/eventService'
import { fixtures } from '../../mocks/fixtures'
import { noteService } from '../../mocks/noteService'
import { syncService } from '../../mocks/syncService'
function workspace() {
  const db = createMock(fixtures())
  return { db, auth: accounts(), notes: noteService(db), sync: syncService(db) }
}
function useWorkspace() {
  const [data] = useState(workspace)
  const [id, setId] = useState(() => (sessionStorage.getItem('astral.signedOut') ? 0 : 101))
  const [revision, refresh] = useState(0)
  // Quyền đổi từ phía trưởng nhóm khác. Bỏ cả dialog, bộ lọc và dữ liệu đang hiển thị.
  const [permissions, reset] = useState(0)
  useEffect(
    () =>
      data.db.teams.subscribe((owner) => {
        if (owner !== id) {
          data.db.history.length = 0
          reset((n) => n + 1)
        }
      }),
    [data, id],
  )
  function switchUser(next: number) {
    data.db.history.length = 0
    // Nạp lại trang không được tự đăng nhập nhầm vào tài khoản mẫu 101.
    if (next === 101) sessionStorage.removeItem('astral.signedOut')
    else sessionStorage.setItem('astral.signedOut', '1')
    setId(next)
  }
  return {
    ...data,
    id,
    switchUser,
    user: data.auth.users.find((u) => u.maND === id)!,
    revision,
    permissions,
    refresh: () => refresh((n) => n + 1),
  }
}
const Context = createContext<ReturnType<typeof useWorkspace> | null>(null)
export function SessionProvider({ children }: { children: ReactNode }) {
  const session = useWorkspace()
  return <Context.Provider value={session}>{children}</Context.Provider>
}
export function useSession() {
  const value = useContext(Context)
  if (!value) throw Error('Thiếu SessionProvider')
  return value
}
