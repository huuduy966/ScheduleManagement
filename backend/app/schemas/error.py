from pydantic import BaseModel, ConfigDict, Field


class ProblemDetails(BaseModel):
    """RFC 9457. maLoi giúp frontend phân biệt các nguyên nhân cùng mã HTTP."""
    model_config = ConfigDict(extra="forbid")

    type: str = "about:blank"
    title: str = Field(min_length=1)
    status: int = Field(ge=400, le=599)
    detail: str = Field(min_length=1)
    ma_loi: str = Field(alias="maLoi", min_length=1)
