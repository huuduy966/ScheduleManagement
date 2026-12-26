import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  clearRefreshToken,
  isGoogleCallbackRoute,
  readRefreshToken,
  writeRefreshToken,
} from './sessionStorage'
import { createLiveClient, createMockClient, getDataSource, type AppClient } from '../../services'
import type { LoginRequest, RegisterRequest } from '../../types/auth'
import type { GroupDto } from '../../types/group'
import type { UpdateProfileRequest, UserDto } from '../../types/user'

function useWorkspace() {
  const rawSource = getDataSource()
  const invalidSource = rawSource !== 'mock' && rawSource !== 'api'
  const mode: 'mock' | 'api' = rawSource === 'api' ? 'api' : 'mock'

  const expiredRef = useRef<(reason: string) => void>(() => {})
  const updateUserRef = useRef<(user: UserDto) => void>(() => {})

  const [client] = useState<AppClient>(() => {
    if (mode === 'api') {
      return createLiveClient({
        onSessionUpdate: (authRes) => {
          writeRefreshToken(authRes.refreshToken)
          updateUserRef.current(authRes.nguoiDung)
        },
        onExpired: () => expiredRef.current('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'),
      })
    }
    const initialId = sessionStorage.getItem('astral.signedOut') ? 0 : 101
    return createMockClient(initialId)
  })

  // Khởi tạo đồng bộ cho mock mode để render đầu tiên không bị redirect sang /login.
  const [user, setUser] = useState<UserDto | null>(() => {
    if (mode !== 'mock') return null
    const initialId = client.getMockUser?.() ?? 0
    if (!initialId) return null
    const found = client.mockAuth?.users.find((u) => u.maND === initialId) ?? null
    return found ? { ...found } : null
  })
  const [groups, setGroups] = useState<GroupDto[]>(() => {
    if (mode !== 'mock') return []
    const initialId = client.getMockUser?.() ?? 0
    return initialId ? (client.mockDb?.teams.list(initialId) ?? []) : []
  })
  const [initialRefresh] = useState<string | null>(() => {
    if (mode !== 'api' || typeof window === 'undefined') return null
    const { pathname, search } = window.location
    if (pathname === '/login' || pathname === '/register') return null
    if (isGoogleCallbackRoute(pathname, search)) return null
    return readRefreshToken()
  })
  const [restoring, setRestoring] = useState<boolean>(() => Boolean(initialRefresh))
  const [revision, setRevision] = useState(0)
  const [permissions, setPermissions] = useState(0)
  const [expiredMessage, setExpiredMessage] = useState('')
  const groupRequest = useRef(0)

  const clearSession = useCallback(
    (reason = '') => {
      client.http?.setTokens(null)
      groupRequest.current++
      if (client.mockDb) client.mockDb.history.length = 0
      if (client.mode === 'api') {
        clearRefreshToken()
      } else {
        sessionStorage.setItem('astral.signedOut', '1')
        client.setMockUser?.(0)
      }
      setRestoring(false)
      setUser(null)
      setGroups([])
      setExpiredMessage(reason)
      setRevision((n) => n + 1)
    },
    [client],
  )
  useEffect(() => {
    expiredRef.current = clearSession
    updateUserRef.current = (next) => setUser(next)
  }, [clearSession])

  useEffect(() => {
    if (client.mode !== 'api' || !initialRefresh || !client.http) return
    let active = true
    const request = ++groupRequest.current
    client.http
      .restoreSession(initialRefresh)
      .then(async (authRes) => {
        if (!active) return
        writeRefreshToken(authRes.refreshToken)
        setExpiredMessage('')
        setUser(authRes.nguoiDung)
        const nextGroups = await client.groups.list().catch(() => [])
        if (!active || request !== groupRequest.current) return
        setGroups(nextGroups)
        setRevision((n) => n + 1)
        setRestoring(false)
      })
      .catch((err) => {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        clearRefreshToken()
        client.http?.setTokens(null)
        setUser(null)
        setGroups([])
        setRestoring(false)
      })
    return () => {
      active = false
    }
  }, [client, initialRefresh])

  const id = user?.maND ?? 0

  // Quyền đổi từ phía trưởng nhóm khác trong mock mode (F6.5).
  useEffect(() => {
    if (!client.mockDb) return
    return client.mockDb.teams.subscribe((owner) => {
      if (owner !== id) {
        client.mockDb!.history.length = 0
        setGroups(id ? client.mockDb!.teams.list(id) : [])
        setPermissions((n) => n + 1)
      }
    })
  }, [client, id])

  const refreshGroups = useCallback(async () => {
    const request = ++groupRequest.current
    if (!user) {
      setGroups([])
      return []
    }
    const next = await client.groups.list()
    if (request === groupRequest.current) setGroups(next)
    return next
  }, [client, user])

  const refreshProfile = useCallback(async () => {
    if (!user && !client.http?.getTokens()) return null
    const me = await client.users.getMe()
    setUser(me)
    setRevision((n) => n + 1)
    return me
  }, [client, user])

  const register = useCallback(
    async (data: RegisterRequest) => client.auth.register(data),
    [client],
  )

  const login = useCallback(
    async (data: LoginRequest) => {
      const authRes = await client.auth.login(data)
      if (client.mode === 'api') {
        client.http?.setTokens({
          accessToken: authRes.accessToken,
          refreshToken: authRes.refreshToken,
          hetHanLuc: authRes.hetHanLuc,
        })
        writeRefreshToken(authRes.refreshToken)
        setRestoring(false)
      } else {
        if (authRes.nguoiDung.maND === 101) sessionStorage.removeItem('astral.signedOut')
        else sessionStorage.setItem('astral.signedOut', '1')
        client.setMockUser?.(authRes.nguoiDung.maND)
      }
      if (client.mockDb) client.mockDb.history.length = 0
      setExpiredMessage('')
      const request = ++groupRequest.current
      setGroups([])
      setUser(authRes.nguoiDung)
      const nextGroups = await client.groups.list().catch(() => [])
      if (request === groupRequest.current) setGroups(nextGroups)
      setRevision((n) => n + 1)
      return authRes.nguoiDung
    },
    [client],
  )

  const logout = useCallback(
    (reason = '') => {
      clearSession(reason)
    },
    [clearSession],
  )

  const updateProfile = useCallback(
    async (data: UpdateProfileRequest) => {
      const updated = await client.users.updateMe(data)
      setUser(updated)
      setRevision((n) => n + 1)
      return updated
    },
    [client],
  )

  const switchUser = useCallback(
    (next: number) => {
      if (client.mode === 'api') {
        if (next === 0) clearSession('')
        return
      }
      client.mockDb!.history.length = 0
      if (next === 101) sessionStorage.removeItem('astral.signedOut')
      else sessionStorage.setItem('astral.signedOut', '1')
      client.setMockUser?.(next)
      const found = client.mockAuth?.users.find((u) => u.maND === next) ?? null
      setExpiredMessage('')
      setUser(found ? { ...found } : null)
      setGroups(next ? client.mockDb!.teams.list(next) : [])
      setRevision((n) => n + 1)
    },
    [client, clearSession],
  )

  const refresh = useCallback(() => {
    if (client.mode === 'mock' && id) {
      const found = client.mockAuth?.users.find((u) => u.maND === id) ?? null
      if (found) setUser({ ...found })
      setGroups(client.mockDb?.teams.list(id) ?? [])
    }
    setRevision((n) => n + 1)
  }, [client, id])

  return {
    invalidSource,
    mode,
    client,
    id,
    user,
    groups,
    restoring,
    revision,
    permissions,
    expiredMessage,
    login,
    register,
    logout,
    updateProfile,
    refreshProfile,
    refreshGroups,
    switchUser,
    refresh,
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
