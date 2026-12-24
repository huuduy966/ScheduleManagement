from datetime import datetime

from pydantic import model_validator

from app.schemas.base import MatKhau, Schema, Ten


class UserDto(Schema):
    """Không có mat_khau_bam và refresh_token: hai cột này không bao giờ trả về client."""
    ma_nd: int
    email: str
    ho_ten: str
    email_google: str | None = None
    da_lien_ket_google: bool
    ngay_tao: datetime


class UpdateProfileRequest(Schema):
    ho_ten: Ten | None = None
    mat_khau_cu: str | None = None
    mat_khau_moi: MatKhau | None = None

    @model_validator(mode="after")
    def du_cap_mat_khau(self):
        if not self.model_fields_set or any(getattr(self, name) is None for name in self.model_fields_set):
            raise ValueError("Cần ít nhất một trường hợp lệ.")
        if (self.mat_khau_cu is None) != (self.mat_khau_moi is None):
            raise ValueError("Đổi mật khẩu cần cả mật khẩu cũ và mật khẩu mới.")
        return self
