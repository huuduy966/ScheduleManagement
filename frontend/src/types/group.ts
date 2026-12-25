export type GroupDto = {
  maNhom: number
  tenNhom: string
  maTruongNhom: number
  laTruongNhom: boolean
  moLichChung: boolean
  soThanhVien: number
  ngayTao: string
  ngaySua: string
}
export type GroupMemberDto = {
  maND: number
  hoTen: string
  email: string
  laTruongNhom: boolean
  ngayThamGia: string
}
export type CreateGroupRequest = { tenNhom: string; moLichChung?: boolean }
export type UpdateGroupRequest = { tenNhom: string; moLichChung: boolean }
export type UpdateSharingRequest = { moLichChung: boolean }
export type AddMemberRequest = { maND?: number; email?: string }
