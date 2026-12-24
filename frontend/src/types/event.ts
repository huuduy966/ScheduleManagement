export type Visibility = 'RiengTu' | 'CongKhai' | 'GioiHan'
export type EventFields = {
  tieuDe: string
  moTa?: string | null
  gioBatDau?: string | null
  gioKetThuc?: string | null
  ngayBatDau?: string | null
  ngayKetThuc?: string | null
  muiGio?: string | null
  cheDoXem?: Visibility | null
  danhSachNguoiXem?: number[] | null
}
export type UpdateEventRequest = EventFields
export type CreateEventRequest = EventFields & { maNhom?: number | null }
export type EventDto = CreateEventRequest & {
  maSuKien: number
  maNguoiTao: number
  cheDoXem: Visibility
  trangThaiDongBo: 'NoiBo' | 'ChoDongBo' | 'DaDongBo' | 'LoiDongBo' | 'ChoDoiSoat'
  ngayTao: string
  ngaySua: string
}
export type DateRange = { from: string; to: string }
export type ViewerRequest = { cheDoXem: 'CongKhai' | 'GioiHan'; danhSachMaND: number[] }
export type ProblemDetails = {
  type?: string
  title: string
  status: number
  detail: string
  maLoi: string
}
