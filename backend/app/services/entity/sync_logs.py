"""ENT-07: Truy vấn và ghi nhật ký đồng bộ bảng GoogleSyncLogs, không commit giao dịch."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.sync_log import GoogleSyncLog


def get_latest_sync_token(db: Session, user_id: int, calendar_id: str) -> str | None:
    return db.scalar(
        select(GoogleSyncLog.sync_token)
        .where(
            GoogleSyncLog.ma_nd == user_id,
            GoogleSyncLog.ma_lich_google == calendar_id,
            GoogleSyncLog.trang_thai == "ThanhCong",
            GoogleSyncLog.sync_token.is_not(None),
        )
        .order_by(GoogleSyncLog.ma_nhat_ky.desc())
        .limit(1)
    )


def add_log(db: Session, log: GoogleSyncLog) -> GoogleSyncLog:
    db.add(log)
    db.flush()
    return log


def list_logs(
    db: Session, user_id: int, calendar_id: str, limit: int = 20
) -> list[GoogleSyncLog]:
    return list(
        db.scalars(
            select(GoogleSyncLog)
            .where(
                GoogleSyncLog.ma_nd == user_id,
                GoogleSyncLog.ma_lich_google == calendar_id,
            )
            .order_by(GoogleSyncLog.ma_nhat_ky.desc())
            .limit(limit)
        ).all()
    )
