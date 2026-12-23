from datetime import datetime

from sqlalchemy import BigInteger, DateTime, ForeignKey, Identity, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class GoogleSyncLog(Base):
    __tablename__ = "GoogleSyncLogs"

    ma_nhat_ky: Mapped[int] = mapped_column("MaNhatKy", BigInteger, Identity(), primary_key=True)
    ma_nd: Mapped[int] = mapped_column(
        "MaND", ForeignKey("Users.MaND", ondelete="CASCADE"), index=True)
    ma_su_kien: Mapped[int | None] = mapped_column(
        "MaSuKien", ForeignKey("ScheduleEvents.MaSuKien", ondelete="SET NULL"), index=True)
    ma_lich_google: Mapped[str] = mapped_column("MaLichGoogle", Text)
    thao_tac: Mapped[str] = mapped_column("ThaoTac", String(30))
    nguon_dong_bo: Mapped[str] = mapped_column("NguonDongBo", String(20))
    trang_thai: Mapped[str] = mapped_column("TrangThai", String(20))
    sync_token: Mapped[str | None] = mapped_column("SyncToken", Text)
    gio_bat_dau: Mapped[datetime] = mapped_column(
        "GioBatDau", DateTime(timezone=True), server_default=func.now())
    gio_ket_thuc: Mapped[datetime | None] = mapped_column("GioKetThuc", DateTime(timezone=True))
    ma_loi: Mapped[str | None] = mapped_column("MaLoi", String(50))
    noi_dung_loi: Mapped[str | None] = mapped_column("NoiDungLoi", Text)
    gio_thu_lai: Mapped[datetime | None] = mapped_column("GioThuLai", DateTime(timezone=True))
