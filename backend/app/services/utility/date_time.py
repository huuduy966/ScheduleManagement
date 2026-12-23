"""UTL-05. So sánh hai mốc sau khi DTO đã xác định kiểu thời gian."""
from app.schemas.event import UpdateEventRequest
from app.services.utility.errors import AppError


def check_time_order(event: UpdateEventRequest) -> None:
    """Sự kiện cả ngày tính cả ngày cuối. Hai mốc giờ phải khác nhau."""
    if event.gio_bat_dau is not None and event.gio_ket_thuc is not None:
        invalid = event.gio_ket_thuc <= event.gio_bat_dau
    elif event.ngay_bat_dau is not None and event.ngay_ket_thuc is not None:
        invalid = event.ngay_ket_thuc < event.ngay_bat_dau
    else:
        raise AppError("DU_LIEU_KHONG_HOP_LE")
    if invalid:
        raise AppError("THU_TU_THOI_GIAN_KHONG_HOP_LE")
