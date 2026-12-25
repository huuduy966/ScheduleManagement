from datetime import datetime
from typing import Annotated

from pydantic import Field, model_validator
from pydantic_core import PydanticCustomError

from app.schemas.base import NoiDung, Schema


class UpdateNoteRequest(Schema):
    noi_dung: NoiDung


class CreateNoteRequest(UpdateNoteRequest):
    ma_su_kien: Annotated[int, Field(gt=0)] | None = None
    ma_nhom: Annotated[int, Field(gt=0)] | None = None

    @model_validator(mode="after")
    def mot_doi_tuong(self):
        if self.ma_su_kien is not None and self.ma_nhom is not None:
            raise PydanticCustomError(
                "GHI_CHU_HAI_DOI_TUONG", "Chỉ truyền một trong hai: maSuKien hoặc maNhom.")
        return self


class NoteDto(Schema):
    ma_ghi_chu: int
    ma_nguoi_viet: int
    ma_su_kien: int | None = None
    ma_nhom: int | None = None
    noi_dung: str
    ngay_tao: datetime
    ngay_sua: datetime
