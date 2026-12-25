export type UserDto = {
  maND: number
  hoTen: string
  email: string
  daLienKetGoogle: boolean
  emailGoogle: string | null
}
export type UpdateProfileRequest = { hoTen: string; matKhauCu?: string; matKhauMoi?: string }
