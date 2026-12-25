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
export type AddMemberRequest = { maND?: number; email?: string }
