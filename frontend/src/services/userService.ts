import type { UpdateProfileRequest, UserDto } from '../types/user'
import type { HttpClient } from './http'

export type UserApi = {
  getMe: () => Promise<UserDto>
  updateMe: (data: UpdateProfileRequest) => Promise<UserDto>
}

export function createUserApi(http: HttpClient): UserApi {
  return {
    getMe: () => http.request<UserDto>('/users/me'),
    updateMe: (data) => http.request<UserDto>('/users/me', { method: 'PUT', body: data }),
  }
}
