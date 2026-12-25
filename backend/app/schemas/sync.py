from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field

from app.schemas.base import Schema


class SyncRequest(Schema):
    huong_dong_bo: Literal["HaiChieu", "DayLen", "KeoVe"] = "HaiChieu"
    ma_nhom: Annotated[int, Field(gt=0)] | None = None  # bỏ trống là đồng bộ lịch cá nhân


class SyncResultDto(Schema):
    trang_thai: Literal["HoanTat", "ChuaHoanTat"]
    so_su_kien_day_len: int
    so_su_kien_keo_ve: int
    so_cho_doi_soat: int
    so_loi: int
    thoi_diem_dong_bo: datetime
