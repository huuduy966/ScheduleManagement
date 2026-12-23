from datetime import date, datetime

from sqlalchemy import (
    BigInteger, CheckConstraint, Date, DateTime, Enum, ForeignKey, ForeignKeyConstraint,
    Identity, Index, String, Text, UniqueConstraint, func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.enums import CheDoXem, TrangThaiDongBo


class ScheduleEvent(Base):
    __tablename__ = "ScheduleEvents"

    ma_su_kien: Mapped[int] = mapped_column("MaSuKien", BigInteger, Identity(), primary_key=True)
    ma_nguoi_tao: Mapped[int] = mapped_column(
        "MaNguoiTao", ForeignKey("Users.MaND", ondelete="RESTRICT"))
    # NULL là công việc cá nhân, có giá trị là lịch nhóm.
    ma_nhom: Mapped[int | None] = mapped_column(
        "MaNhom", ForeignKey("Groups.MaNhom", ondelete="CASCADE"), index=True)
    tieu_de: Mapped[str] = mapped_column("TieuDe", String(255))
    mo_ta: Mapped[str | None] = mapped_column("MoTa", Text)
    gio_bat_dau: Mapped[datetime | None] = mapped_column("GioBatDau", DateTime(timezone=True))
    gio_ket_thuc: Mapped[datetime | None] = mapped_column("GioKetThuc", DateTime(timezone=True))
    ngay_bat_dau: Mapped[date | None] = mapped_column("NgayBatDau", Date)
    ngay_ket_thuc: Mapped[date | None] = mapped_column("NgayKetThuc", Date)
    mui_gio: Mapped[str | None] = mapped_column("MuiGio", String(100))
    # native_enum=False: lưu varchar(20) đúng như ERD, kèm CHECK giới hạn giá trị.
    che_do_xem: Mapped[CheDoXem] = mapped_column(
        "CheDoXem",
        Enum(CheDoXem, native_enum=False, length=20, create_constraint=True,
             name="ck_ScheduleEvents_CheDoXem"),
        server_default=CheDoXem.RiengTu)
    ma_lich_google: Mapped[str | None] = mapped_column("MaLichGoogle", Text)
    ma_su_kien_google: Mapped[str | None] = mapped_column("MaSuKienGoogle", Text)
    etag: Mapped[str | None] = mapped_column("ETag", Text)
    ngay_sua_google: Mapped[datetime | None] = mapped_column(
        "NgaySuaGoogle", DateTime(timezone=True))
    ngay_tao: Mapped[datetime] = mapped_column(
        "NgayTao", DateTime(timezone=True), server_default=func.now())
    ngay_sua: Mapped[datetime] = mapped_column(
        "NgaySua", DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    ngay_xoa: Mapped[datetime | None] = mapped_column("NgayXoa", DateTime(timezone=True))
    trang_thai_dong_bo: Mapped[TrangThaiDongBo] = mapped_column(
        "TrangThaiDongBo",
        Enum(TrangThaiDongBo, native_enum=False, length=20, create_constraint=True,
             name="ck_ScheduleEvents_TrangThaiDongBo"),
        server_default=TrangThaiDongBo.NoiBo)

    __table_args__ = (
        # Đích của khóa ngoại kép trong EventAllowedViewers.
        UniqueConstraint("MaSuKien", "MaNhom", name="uq_ScheduleEvents_MaSuKien_MaNhom"),
        UniqueConstraint("MaLichGoogle", "MaSuKienGoogle", name="uq_ScheduleEvents_Google"),
        # Đúng một trong hai kiểu thời gian: theo giờ hoặc cả ngày. Phải có IS NOT NULL
        # cho cả hai mốc, vì CHECK coi kết quả NULL là hợp lệ.
        CheckConstraint(
            '("GioBatDau" IS NOT NULL AND "GioKetThuc" IS NOT NULL'
            ' AND "GioKetThuc" > "GioBatDau"'
            ' AND "NgayBatDau" IS NULL AND "NgayKetThuc" IS NULL)'
            ' OR ("NgayBatDau" IS NOT NULL AND "NgayKetThuc" IS NOT NULL'
            ' AND "NgayKetThuc" >= "NgayBatDau"'
            ' AND "GioBatDau" IS NULL AND "GioKetThuc" IS NULL)',
            name="ck_ScheduleEvents_ThoiGian"),
        Index("ix_ScheduleEvents_MaNguoiTao_GioBatDau", "MaNguoiTao", "GioBatDau"),
    )


class EventAllowedViewer(Base):
    __tablename__ = "EventAllowedViewers"

    ma_su_kien: Mapped[int] = mapped_column("MaSuKien", BigInteger, primary_key=True)
    ma_nd: Mapped[int] = mapped_column("MaND", BigInteger, primary_key=True)
    ma_nhom: Mapped[int] = mapped_column("MaNhom", BigInteger)
    ngay_cap_quyen: Mapped[datetime] = mapped_column(
        "NgayCapQuyen", DateTime(timezone=True), server_default=func.now())

    __table_args__ = (
        # Sự kiện phải thuộc đúng nhóm MaNhom.
        ForeignKeyConstraint(
            ["MaSuKien", "MaNhom"], ["ScheduleEvents.MaSuKien", "ScheduleEvents.MaNhom"],
            name="fk_EventAllowedViewers_ScheduleEvents", ondelete="CASCADE"),
        # Người xem phải là thành viên nhóm; rời nhóm thì quyền xem tự mất.
        ForeignKeyConstraint(
            ["MaNhom", "MaND"], ["GroupMembers.MaNhom", "GroupMembers.MaND"],
            name="fk_EventAllowedViewers_GroupMembers", ondelete="CASCADE"),
        Index("ix_EventAllowedViewers_MaNhom_MaND", "MaNhom", "MaND"),
    )
