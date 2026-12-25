import { accounts } from '../mocks/authService'
import { createMock, type MockCalendar } from '../mocks/eventService'
import { fixtures } from '../mocks/fixtures'
import { noteService } from '../mocks/noteService'
import { syncService } from '../mocks/syncService'
import type { AuthResponse } from '../types/auth'
import type { GroupMemberDto } from '../types/group'
import type { NoteDto } from '../types/note'
import type { UserDto } from '../types/user'
import { createAuthApi, type AuthApi } from './authService'
import { createEventApi, problem, type EventApi } from './eventService'
import { createGroupApi, type GroupApi } from './groupService'
import { createHttpClient, type HttpClient, type HttpClientConfig } from './http'
import { createNoteApi, type NoteApi } from './noteService'
import { createSyncApi, type SyncApi } from './syncService'
import { createUserApi, type UserApi } from './userService'

export type DataSource = 'mock' | 'api'

export function getDataSource(raw: string | undefined = import.meta.env.VITE_DATA_SOURCE): string {
  const value = (raw ?? 'mock').trim()
  return value || 'mock'
}

export type AppClient = {
  mode: DataSource
  auth: AuthApi
  users: UserApi
  events: EventApi
  notes: NoteApi
  groups: GroupApi
  sync: SyncApi
  http?: HttpClient
  mockDb?: MockCalendar
  mockSync?: ReturnType<typeof syncService>
  mockNotes?: ReturnType<typeof noteService>
  mockAuth?: ReturnType<typeof accounts>
  setMockUser?: (id: number) => void
  getMockUser?: () => number
}

export function createLiveClient(
  callbacks: Pick<HttpClientConfig, 'onSessionUpdate' | 'onExpired'> = {},
): AppClient {
  const http = createHttpClient(callbacks)
  return {
    mode: 'api',
    http,
    auth: createAuthApi(http),
    users: createUserApi(http),
    events: createEventApi(http),
    notes: createNoteApi(http),
    groups: createGroupApi(http),
    sync: createSyncApi(http),
  }
}

export function createMockClient(initialUser = 101): AppClient {
  const db = createMock(fixtures())
  const auth = accounts()
  const notes = noteService(db)
  const sync = syncService(db)
  let currentId = initialUser

  function currentUser(): UserDto {
    const user = auth.users.find((u) => u.maND === currentId)
    if (!user) throw problem(401)
    return user
  }

  function fakeTokens(user: UserDto): AuthResponse {
    return {
      accessToken: `mock-access-${user.maND}`,
      refreshToken: `mock-refresh-${user.maND}`,
      tokenType: 'bearer',
      hetHanLuc: new Date(Date.now() + 3600_000).toISOString(),
      nguoiDung: { ...user },
    }
  }

  return {
    mode: 'mock',
    mockDb: db,
    mockAuth: auth,
    mockNotes: notes,
    mockSync: sync,
    setMockUser: (id: number) => {
      currentId = id
    },
    getMockUser: () => currentId,
    auth: {
      register: async (data) => ({ ...auth.register(data) }),
      login: async (data) => {
        const user = auth.login(data)
        currentId = user.maND
        return fakeTokens(user)
      },
      refresh: async () => fakeTokens(currentUser()),
    },
    users: {
      getMe: async () => ({ ...currentUser() }),
      updateMe: async (data) => {
        const user = currentUser()
        auth.update(user, data)
        return { ...user }
      },
    },
    events: {
      list: (range, maNhom) =>
        maNhom === undefined ? db.personal(currentId).list(range) : db.groups(currentId).list(range),
      get: (id) =>
        db.readable(currentId).some((e) => e.maSuKien === id && e.maNhom != null)
          ? db.groups(currentId).get(id)
          : db.personal(currentId).get(id),
      create: (data) =>
        data.maNhom != null
          ? db.groups(currentId).create(data)
          : db.personal(currentId).create(data),
      update: (id, data) =>
        db.readable(currentId).some((e) => e.maSuKien === id && e.maNhom != null)
          ? db.groups(currentId).update(id, data)
          : db.personal(currentId).update(id, data),
      remove: (id) =>
        db.readable(currentId).some((e) => e.maSuKien === id && e.maNhom != null)
          ? db.groups(currentId).remove(id)
          : db.personal(currentId).remove(id),
      setViewers: (id, data) => db.setViewers(currentId, id, data),
    },
    notes: {
      list: async (query) => {
        const rows = notes.list(currentId)
        if (query?.maNhom !== undefined) return rows.filter((n) => n.maNhom === query.maNhom)
        if (query?.maSuKien !== undefined) return rows.filter((n) => n.maSuKien === query.maSuKien)
        return rows
      },
      create: async (data) => {
        notes.create(currentId, data)
        return { ...notes.list(currentId)[0] }
      },
      update: async (id, data) => {
        notes.change(currentId, id, data.noiDung)
        const updated = notes.list(currentId).find((n) => n.maGhiChu === id)
        if (!updated) throw problem(404)
        return updated as NoteDto
      },
      remove: async (id) => {
        notes.change(currentId, id)
      },
    },
    groups: {
      list: async () => db.teams.list(currentId),
      create: async (data) => {
        const id = db.teams.save(currentId, data.tenNhom, data.moLichChung ?? false)
        return db.teams.list(currentId).find((g) => g.maNhom === id)!
      },
      update: async (id, data) => {
        db.teams.save(currentId, data.tenNhom, data.moLichChung, id)
        return db.teams.list(currentId).find((g) => g.maNhom === id)!
      },
      remove: async (id) => {
        db.teams.remove(currentId, id)
      },
      updateSharing: async (id, data) => {
        db.teams.share(currentId, id, data.moLichChung)
        return db.teams.list(currentId).find((g) => g.maNhom === id)!
      },
      listMembers: async (id): Promise<GroupMemberDto[]> => {
        const memberIds = db.teams.members(currentId, id)
        return memberIds.map((maND) => {
          const person = auth.users.find((u) => u.maND === maND)
          return {
            maND,
            hoTen: person?.hoTen ?? `Thành viên ${maND}`,
            email: person?.email ?? `${maND}@example.test`,
            laTruongNhom: false,
            ngayThamGia: new Date().toISOString(),
          }
        })
      },
      addMember: async (id, data) => {
        db.teams.add(currentId, id, data, auth.users)
        const person = auth.users.find(
          (u) => u.maND === data.maND || u.email === data.email?.trim().toLowerCase(),
        )!
        return {
          maND: person.maND,
          hoTen: person.hoTen,
          email: person.email,
          laTruongNhom: false,
          ngayThamGia: new Date().toISOString(),
        }
      },
      removeMember: async (id, maND) => {
        db.teams.kick(currentId, id, maND)
      },
    },
    sync: {
      getGoogleUrl: async () => {
        throw problem(500, 'Chế độ dữ liệu mẫu không gọi Google OAuth.')
      },
      linkGoogle: async () => {
        const user = currentUser()
        sync.link(user, true)
        return { ...user }
      },
      unlinkGoogle: async () => {
        sync.link(currentUser(), false)
      },
      sync: async (data) => sync.run(currentUser(), data?.maNhom ?? null),
    },
  }
}
