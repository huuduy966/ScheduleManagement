import type { LoginRequest, RegisterRequest } from '../types/auth'
import type { UserDto, UpdateProfileRequest } from '../types/user'
export function validName(value: string) {
  const name = value.trim()
  if (!name || Array.from(name).length > 255) throw Error('Tên cần từ 1 đến 255 ký tự.')
  return name
}
function password(value: string) {
  if (Array.from(value).length < 8 || Array.from(value).length > 100)
    throw Error('Mật khẩu cần từ 8 đến 100 ký tự.')
  return value
}
// Dữ liệu thử chỉ tồn tại trong bộ nhớ trang. Không đưa mật khẩu vào DTO.
export function accounts() {
  const users: UserDto[] = []
  const secrets = new Map<number, string>()
  function register(data: RegisterRequest) {
    const email = data.email.trim().toLowerCase()
    if (email.length > 255 || !/^\S+@[^@\s]+\.\S+$/.test(email)) throw Error('Email không hợp lệ.')
    if (users.some((u) => u.email === email)) throw Error('Email đã được sử dụng.')
    const user = {
      maND: 101 + users.length,
      email,
      hoTen: validName(data.hoTen),
      daLienKetGoogle: false,
      emailGoogle: null,
    }
    secrets.set(user.maND, password(data.matKhau))
    users.push(user)
    return user
  }
  for (const [i, hoTen] of ['Minh Khánh', 'Minh Anh', 'Hải Nam', 'Thu Hà'].entries())
    register({ hoTen, email: 101 + i + '@example.test', matKhau: 'Astral123' })
  function login(data: LoginRequest) {
    const user = users.find((u) => u.email === data.email.trim().toLowerCase())
    if (!user || secrets.get(user.maND) !== data.matKhau)
      throw Error('Email hoặc mật khẩu không đúng.')
    return user
  }
  function update(user: UserDto, data: UpdateProfileRequest) {
    const name = validName(data.hoTen)
    if (data.matKhauCu !== undefined || data.matKhauMoi !== undefined) {
      if (!data.matKhauCu || !data.matKhauMoi) throw Error('Nhập đủ mật khẩu cũ và mới.')
      if (secrets.get(user.maND) !== data.matKhauCu) throw Error('Mật khẩu cũ không đúng.')
      secrets.set(user.maND, password(data.matKhauMoi))
    }
    user.hoTen = name
  }
  return { users, register, login, update }
}
