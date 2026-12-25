export type GoogleAuthUrlDto = { url: string; state: string }
export type LinkGoogleRequest = { authorizationCode: string; redirectUri: string; state: string }
export type SyncDirection = 'HaiChieu' | 'DayLen' | 'KeoVe'
export type SyncRequest = { huongDongBo?: SyncDirection; maNhom?: number | null }
export type SyncResultDto = {
  trangThai: 'HoanTat' | 'ChuaHoanTat'
  soSuKienDayLen: number
  soSuKienKeoVe: number
  soChoDoiSoat: number
  soLoi: number
  thoiDiemDongBo: string
}
