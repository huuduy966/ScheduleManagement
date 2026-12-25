import type { EventDto } from '../../types/event'
export const labels: Record<EventDto['trangThaiDongBo'], string> = {
  NoiBo: 'Chỉ lưu trong ứng dụng',
  ChoDongBo: 'Chờ đồng bộ',
  DaDongBo: 'Đã đồng bộ',
  LoiDongBo: 'Đồng bộ lỗi',
  ChoDoiSoat: 'Cần đối soát',
}
