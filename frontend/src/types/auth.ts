export type LoginRequest = { email: string; matKhau: string }
export type RegisterRequest = LoginRequest & { hoTen: string }
