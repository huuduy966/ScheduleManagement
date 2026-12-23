from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Identity, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class WorkNote(Base):
    __tablename__ = "WorkNotes"

    ma_ghi_chu: Mapped[int] = mapped_column("MaGhiChu", BigInteger, Identity(), primary_key=True)
    ma_nguoi_viet: Mapped[int] = mapped_column(
        "MaNguoiViet", ForeignKey("Users.MaND", ondelete="RESTRICT"), index=True)
    ma_su_kien: Mapped[int | None] = mapped_column(
        "MaSuKien", ForeignKey("ScheduleEvents.MaSuKien", ondelete="CASCADE"), index=True)
    ma_nhom: Mapped[int | None] = mapped_column(
        "MaNhom", ForeignKey("Groups.MaNhom", ondelete="CASCADE"), index=True)
    noi_dung: Mapped[str] = mapped_column("NoiDung", Text)
    ngay_tao: Mapped[datetime] = mapped_column(
        "NgayTao", DateTime(timezone=True), server_default=func.now())
    ngay_sua: Mapped[datetime] = mapped_column(
        "NgaySua", DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    __table_args__ = (
        CheckConstraint('"MaSuKien" IS NULL OR "MaNhom" IS NULL', name="ck_WorkNotes_DoiTuong"),
    )
