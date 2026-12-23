from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, StringConstraints
from pydantic.alias_generators import to_camel


def ten_json(ten: str) -> str:
    """ma_su_kien -> maSuKien, ma_nd -> maND (khớp openapi.yaml)."""
    ket_qua = to_camel(ten)
    return ket_qua[:-2] + "ND" if ten.endswith("_nd") else ket_qua


class Schema(BaseModel):
    """Lớp cha của mọi DTO: Python dùng snake_case, JSON dùng camelCase."""
    model_config = ConfigDict(
        alias_generator=ten_json,
        validate_by_name=True,
        validate_by_alias=True,
        from_attributes=True,  # cho phép UserDto.model_validate(user)
    )


Email = Annotated[EmailStr, Field(max_length=255), AfterValidator(str.lower)]
Ten = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
NoiDung = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
# Không cắt khoảng trắng trong mật khẩu.
MatKhau = Annotated[str, Field(min_length=8, max_length=100)]
# Mã người xem: bỏ mã trùng, giữ thứ tự, để không vi phạm khóa chính EventAllowedViewers.
DanhSachMa = Annotated[
    list[int], AfterValidator(lambda ds: list(dict.fromkeys(ds))), Field(json_schema_extra={"uniqueItems": True})]
