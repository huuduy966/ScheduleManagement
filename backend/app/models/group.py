from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, Identity, String, Text, false, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Group(Base):
    __tablename__ = "Groups"

    ma_nhom: Mapped[int] = mapped_column("MaNhom", BigInteger, Identity(), primary_key=True)
    ma_truong_nhom: Mapped[int] = mapped_column(
        "MaTruongNhom", ForeignKey("Users.MaND", ondelete="RESTRICT"), index=True)
    ten_nhom: Mapped[str] = mapped_column("TenNhom", String(255))
    mo_lich_chung: Mapped[bool] = mapped_column("MoLichChung", Boolean, server_default=false())
    ma_lich_google: Mapped[str | None] = mapped_column("MaLichGoogle", Text, unique=True)
    ngay_tao: Mapped[datetime] = mapped_column(
        "NgayTao", DateTime(timezone=True), server_default=func.now())
    ngay_sua: Mapped[datetime] = mapped_column(
        "NgaySua", DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class GroupMember(Base):
    __tablename__ = "GroupMembers"

    ma_nhom: Mapped[int] = mapped_column(
        "MaNhom", ForeignKey("Groups.MaNhom", ondelete="CASCADE"), primary_key=True)
    ma_nd: Mapped[int] = mapped_column(
        "MaND", ForeignKey("Users.MaND", ondelete="CASCADE"), primary_key=True, index=True)
    ngay_tham_gia: Mapped[datetime] = mapped_column(
        "NgayThamGia", DateTime(timezone=True), server_default=func.now())
