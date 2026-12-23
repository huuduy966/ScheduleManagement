from datetime import date, datetime
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from pydantic import AwareDatetime, Field, model_validator
from pydantic_core import PydanticCustomError

from app.models.enums import CheDoXem, TrangThaiDongBo
from app.schemas.base import DanhSachMa, Schema, Ten

MUI_GIO_MAC_DINH = "Asia/Ho_Chi_Minh"


def _kiem_tra_nguoi_xem(che_do: CheDoXem | None, nguoi_xem: list[int] | None) -> None:
    if che_do == CheDoXem.GioiHan and not nguoi_xem:
        raise PydanticCustomError(
            "CHUA_CHON_NGUOI_XEM", "Chế độ GioiHan cần chọn ít nhất một người xem.")


class UpdateEventRequest(Schema):
    tieu_de: Ten
    mo_ta: str | None = None
    # AwareDatetime bắt buộc có múi giờ, ví dụ 2026-12-25T09:00:00+07:00
    gio_bat_dau: AwareDatetime | None = None
    gio_ket_thuc: AwareDatetime | None = None
    ngay_bat_dau: date | None = None
    ngay_ket_thuc: date | None = None
    mui_gio: Annotated[str, Field(max_length=100)] | None = MUI_GIO_MAC_DINH
    che_do_xem: CheDoXem | None = None
    danh_sach_nguoi_xem: DanhSachMa | None = None

    @model_validator(mode="after")
    def kiem_tra(self):
        gio = (self.gio_bat_dau, self.gio_ket_thuc)
        ngay = (self.ngay_bat_dau, self.ngay_ket_thuc)
        theo_gio = None not in gio and ngay == (None, None) and gio[1] > gio[0]
        ca_ngay = None not in ngay and gio == (None, None) and ngay[1] >= ngay[0]
        if not (theo_gio or ca_ngay):
            raise PydanticCustomError(
                "THOI_GIAN_KHONG_HOP_LE",
                "Dùng đúng một kiểu thời gian (theo giờ hoặc cả ngày) và kết thúc phải hợp lệ.")

        self.mui_gio = self.mui_gio or MUI_GIO_MAC_DINH
        try:
            ZoneInfo(self.mui_gio)
        except (KeyError, ValueError, OSError):
            raise PydanticCustomError(
                "MUI_GIO_KHONG_HOP_LE", "Múi giờ không có trong danh mục IANA.") from None

        _kiem_tra_nguoi_xem(self.che_do_xem, self.danh_sach_nguoi_xem)
        return self


class CreateEventRequest(UpdateEventRequest):
    ma_nhom: int | None = None  # có giá trị khi tạo sự kiện nhóm

    @model_validator(mode="after")
    def kiem_tra_nhom(self):
        if self.ma_nhom is not None and self.che_do_xem == CheDoXem.RiengTu:
            raise PydanticCustomError(
                "CHE_DO_XEM_KHONG_HOP_LE", "Sự kiện nhóm không dùng chế độ RiengTu.")
        return self


class EventDto(Schema):
    ma_su_kien: int
    ma_nguoi_tao: int
    ma_nhom: int | None = None
    tieu_de: str
    mo_ta: str | None = None
    gio_bat_dau: datetime | None = None
    gio_ket_thuc: datetime | None = None
    ngay_bat_dau: date | None = None
    ngay_ket_thuc: date | None = None
    mui_gio: str | None = None
    che_do_xem: CheDoXem
    danh_sach_nguoi_xem: list[int] | None = None  # chỉ điền khi Trưởng nhóm xem
    trang_thai_dong_bo: TrangThaiDongBo
    ngay_tao: datetime
    ngay_sua: datetime


class SetEventViewersRequest(Schema):
    che_do_xem: Literal[CheDoXem.CongKhai, CheDoXem.GioiHan]
    danh_sach_ma_nd: DanhSachMa = Field(default_factory=list)

    @model_validator(mode="after")
    def kiem_tra(self):
        _kiem_tra_nguoi_xem(self.che_do_xem, self.danh_sach_ma_nd)
        return self
