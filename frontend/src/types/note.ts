export type CreateNoteRequest = { noiDung: string; maNhom: number | null; maSuKien: number | null }
export type NoteDto = CreateNoteRequest & {
  maGhiChu: number
  maNguoiViet: number
  ngayTao: string
  ngaySua: string
}
