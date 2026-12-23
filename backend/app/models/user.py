from datetime import datetime

from sqlalchemy import BigInteger, DateTime, Identity, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class User(Base):
    __tablename__ = "Users"

    ma_nd: Mapped[int] = mapped_column("MaND", BigInteger, Identity(), primary_key=True)
    email: Mapped[str] = mapped_column("Email", String(255), unique=True)
    ho_ten: Mapped[str] = mapped_column("HoTen", String(255))
    mat_khau_bam: Mapped[str] = mapped_column("MatKhauBam", Text)
    ma_tk_google: Mapped[str | None] = mapped_column("MaTKGoogle", Text, unique=True)
    email_google: Mapped[str | None] = mapped_column("EmailGoogle", Text)
    ma_lich_google: Mapped[str | None] = mapped_column("MaLichGoogle", Text)
    # Refresh token của Google, phải mã hóa trước khi lưu.
    refresh_token: Mapped[str | None] = mapped_column("RefreshToken", Text)
    ngay_tao: Mapped[datetime] = mapped_column(
        "NgayTao", DateTime(timezone=True), server_default=func.now())
    ngay_sua: Mapped[datetime] = mapped_column(
        "NgaySua", DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    @property
    def da_lien_ket_google(self) -> bool:
        return self.ma_tk_google is not None
