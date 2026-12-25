"""ENT-06: Truy vấn dữ liệu bảng EventAllowedViewers, không commit giao dịch."""
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.event import EventAllowedViewer


def list_viewer_ids(db: Session, event_id: int) -> list[int]:
    return list(
        db.scalars(
            select(EventAllowedViewer.ma_nd)
            .where(EventAllowedViewer.ma_su_kien == event_id)
            .order_by(EventAllowedViewer.ma_nd)
        ).all()
    )


def list_viewer_ids_by_event_ids(db: Session, event_ids: list[int]) -> dict[int, list[int]]:
    if not event_ids:
        return {}
    rows = db.execute(
        select(EventAllowedViewer.ma_su_kien, EventAllowedViewer.ma_nd)
        .where(EventAllowedViewer.ma_su_kien.in_(event_ids))
        .order_by(EventAllowedViewer.ma_su_kien, EventAllowedViewer.ma_nd)
    ).all()
    result: dict[int, list[int]] = {}
    for event_id, user_id in rows:
        result.setdefault(event_id, []).append(user_id)
    return result


def list_allowed_event_ids(db: Session, group_id: int, user_id: int) -> set[int]:
    return set(
        db.scalars(
            select(EventAllowedViewer.ma_su_kien).where(
                EventAllowedViewer.ma_nhom == group_id,
                EventAllowedViewer.ma_nd == user_id,
            )
        ).all()
    )


def is_allowed_viewer(db: Session, event_id: int, user_id: int) -> bool:
    return (
        db.scalar(
            select(EventAllowedViewer.ma_nd).where(
                EventAllowedViewer.ma_su_kien == event_id,
                EventAllowedViewer.ma_nd == user_id,
            )
        )
        is not None
    )


def replace_viewers(db: Session, event_id: int, group_id: int, user_ids: list[int]) -> None:
    db.execute(delete(EventAllowedViewer).where(EventAllowedViewer.ma_su_kien == event_id))
    db.flush()
    unique_ids = list(dict.fromkeys(user_ids))
    if unique_ids:
        db.add_all(
            [
                EventAllowedViewer(ma_su_kien=event_id, ma_nd=uid, ma_nhom=group_id)
                for uid in unique_ids
            ]
        )
        db.flush()


def delete_by_event(db: Session, event_id: int) -> None:
    db.execute(delete(EventAllowedViewer).where(EventAllowedViewer.ma_su_kien == event_id))
    db.flush()


def delete_by_group_member(db: Session, group_id: int, user_id: int) -> None:
    db.execute(
        delete(EventAllowedViewer).where(
            EventAllowedViewer.ma_nhom == group_id,
            EventAllowedViewer.ma_nd == user_id,
        )
    )
    db.flush()
