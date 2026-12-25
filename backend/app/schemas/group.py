from datetime import datetime
from typing import Annotated

from pydantic import Field, model_validator
from pydantic_core import PydanticCustomError

from app.schemas.base import Email, Schema, Ten


class CreateGroupRequest(Schema):
    ten_nhom: Ten
    mo_lich_chung: bool = False


class UpdateGroupRequest(Schema):
    ten_nhom: Ten
    mo_lich_chung: bool


class UpdateSharingRequest(Schema):
    mo_lich_chung: bool


class GroupDto(Schema):
    ma_nhom: int
    ten_nhom: str
    ma_truong_nhom: int
    la_truong_nhom: bool  # service tính: người gọi có phải Trưởng nhóm không
    mo_lich_chung: bool
    so_thanh_vien: int    # service đếm từ GroupMembers
    ngay_tao: datetime
    ngay_sua: datetime


class AddMemberRequest(Schema):
    email: Email | None = None
    ma_nd: Annotated[int, Field(gt=0)] | None = None

    @model_validator(mode="after")
    def dung_mot_truong(self):
        if (self.email is None) == (self.ma_nd is None):
            raise PydanticCustomError(
                "THIEU_NGUOI_DUNG", "Truyền đúng một trong hai: email hoặc maND.")
        return self


class GroupMemberDto(Schema):
    ma_nd: int
    ho_ten: str
    email: str
    la_truong_nhom: bool
    ngay_tham_gia: datetime
