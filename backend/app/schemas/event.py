import re
from datetime import date, datetime
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from pydantic import AwareDatetime, ConfigDict, Field, field_validator, model_validator
from pydantic_core import PydanticCustomError

from app.models.enums import CheDoXem, TrangThaiDongBo
from app.schemas.base import DanhSachMa, Schema, Ten

MUI_GIO_MAC_DINH = "Asia/Ho_Chi_Minh"
DATE_FORMAT = r"^\d{4}-\d{2}-\d{2}$"
TIME_FORMAT = r"^\d{4}-\d{2}-\d{2}[Tt]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})$"


def _time_schema(schema: dict) -> None:
    """Ràng buộc cả cặp bắt buộc và cặp còn lại phải thiếu hoặc null."""
    fields = schema["properties"]
    if "gioBatDau" in fields:
        hours, days = ["gioBatDau", "gioKetThuc"], ["ngayBatDau", "ngayKetThuc"]
    else:
        hours, days = ["gio_bat_dau", "gio_ket_thuc"], ["ngay_bat_dau", "ngay_ket_thuc"]
    schema["oneOf"] = [
        {
            "required": required,
            "properties": {
                **{key: {"type": "string", "pattern": pattern} for key in required},
                **{key: {"type": "null"} for key in unused},
            },
        }
        for required, unused, pattern in [(hours, days, TIME_FORMAT), (days, hours, DATE_FORMAT)]
    ]


def _kiem_tra_nguoi_xem(che_do: CheDoXem | None, nguoi_xem: list[int] | None) -> None:
    if che_do == CheDoXem.GioiHan and not nguoi_xem:
        raise PydanticCustomError(
            "CHUA_CHON_NGUOI_XEM", "Chế độ GioiHan cần chọn ít nhất một người xem.")


class UpdateEventRequest(Schema):

    tieu_de: Ten | None = None
    mo_ta: str | None = None
    # AwareDatetime bắt buộc có múi giờ, ví dụ 2026-12-25T09:00:00+07:00
    gio_bat_dau: AwareDatetime | None = None
    gio_ket_thuc: AwareDatetime | None = None
    ngay_bat_dau: date | None = None
    ngay_ket_thuc: date | None = None
    mui_gio: Annotated[str, Field(max_length=100)] | None = MUI_GIO_MAC_DINH
    che_do_xem: CheDoXem | None = None
    danh_sach_nguoi_xem: DanhSachMa | None = None

    @field_validator("gio_bat_dau", "gio_ket_thuc", "ngay_bat_dau", "ngay_ket_thuc", mode="wrap")
    @classmethod
    def dung_dinh_dang(cls, value, handler):
        parsed = handler(value)
        if parsed is None or type(value) is type(parsed):
            return parsed
        # Pydantic còn chấp nhận Unix timestamp hoặc giờ 00:00 cho trường ngày.
        pattern = TIME_FORMAT if isinstance(parsed, datetime) else DATE_FORMAT
        if not isinstance(value, str) or not re.fullmatch(pattern, value):
            raise ValueError("Cần YYYY-MM-DD hoặc thời gian RFC 3339 có múi giờ.")
        return parsed

    @model_validator(mode="after")
    def kiem_tra(self):
        gio = (self.gio_bat_dau, self.gio_ket_thuc)
        ngay = (self.ngay_bat_dau, self.ngay_ket_thuc)
        theo_gio = None not in gio and ngay == (None, None)
        ca_ngay = None not in ngay and gio == (None, None)
        has_time = bool(self.model_fields_set & {"gio_bat_dau", "gio_ket_thuc", "ngay_bat_dau", "ngay_ket_thuc"})
        if not self.model_fields_set or ("tieu_de" in self.model_fields_set and self.tieu_de is None):
            raise ValueError("Cần ít nhất một trường hợp lệ.")
        if has_time and not (theo_gio or ca_ngay):
            raise PydanticCustomError(
                "THOI_GIAN_KHONG_HOP_LE",
                "Cần đúng một cặp thời gian theo giờ hoặc một cặp ngày.")

        self.mui_gio = self.mui_gio or MUI_GIO_MAC_DINH
        try:
            ZoneInfo(self.mui_gio)
        except (KeyError, ValueError, OSError):
            raise PydanticCustomError(
                "MUI_GIO_KHONG_HOP_LE", "Múi giờ không có trong danh mục IANA.") from None

        _kiem_tra_nguoi_xem(self.che_do_xem, self.danh_sach_nguoi_xem)
        return self


class CreateEventRequest(UpdateEventRequest):
    model_config = ConfigDict(json_schema_extra=_time_schema)
    tieu_de: Ten
    ma_nhom: int | None = None  # có giá trị khi tạo sự kiện nhóm

    @model_validator(mode="after")
    def kiem_tra_nhom(self):
        if self.gio_bat_dau is None and self.ngay_bat_dau is None:
            raise ValueError("Cần một cặp thời gian.")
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
