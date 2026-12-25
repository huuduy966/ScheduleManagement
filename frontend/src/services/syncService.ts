import type { GoogleAuthUrlDto, LinkGoogleRequest, SyncRequest, SyncResultDto } from '../types/sync'
import type { UserDto } from '../types/user'
import type { HttpClient } from './http'

export type SyncApi = {
  getGoogleUrl: () => Promise<GoogleAuthUrlDto>
  linkGoogle: (data: LinkGoogleRequest) => Promise<UserDto>
  unlinkGoogle: () => Promise<void>
  sync: (data?: SyncRequest) => Promise<SyncResultDto>
}

export function createSyncApi(http: HttpClient): SyncApi {
  return {
    getGoogleUrl: () => http.request<GoogleAuthUrlDto>('/auth/google/link'),
    linkGoogle: (data) => http.request<UserDto>('/auth/google/link', { method: 'POST', body: data }),
    unlinkGoogle: () => http.request<void>('/auth/google/link', { method: 'DELETE' }),
    sync: (data = {}) =>
      http.request<SyncResultDto>('/sync/google', {
        method: 'POST',
        body: { huongDongBo: data.huongDongBo ?? 'HaiChieu', maNhom: data.maNhom ?? null },
      }),
  }
}
