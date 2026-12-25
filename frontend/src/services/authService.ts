import type { AuthResponse, LoginRequest, RegisterRequest } from '../types/auth'
import type { UserDto } from '../types/user'
import type { HttpClient } from './http'

export type AuthApi = {
  register: (data: RegisterRequest) => Promise<UserDto>
  login: (data: LoginRequest) => Promise<AuthResponse>
  refresh: (refreshToken: string) => Promise<AuthResponse>
}

export function createAuthApi(http: HttpClient): AuthApi {
  return {
    register: (data) =>
      http.request<UserDto>('/auth/register', { method: 'POST', body: data, auth: false }),
    login: (data) =>
      http.request<AuthResponse>('/auth/login', { method: 'POST', body: data, auth: false }),
    refresh: (refreshToken) =>
      http.request<AuthResponse>('/auth/refresh', {
        method: 'POST',
        body: { refreshToken },
        auth: false,
      }),
  }
}
