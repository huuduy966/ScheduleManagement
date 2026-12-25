import type { UserDto } from './user'

export type LoginRequest = { email: string; matKhau: string }
export type RegisterRequest = LoginRequest & { hoTen: string }
export type RefreshTokenRequest = { refreshToken: string }
export type AuthResponse = {
  accessToken: string
  refreshToken: string
  tokenType?: string
  hetHanLuc: string
  nguoiDung: UserDto
}
