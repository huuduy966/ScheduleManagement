"""Truy vấn dữ liệu cá nhân, không commit giao dịch."""
from sqlalchemy import DateTime, delete, func, or_, select
from app.models.enums import TrangThaiDongBo
from app.models.event import EventAllowedViewer, ScheduleEvent
from app.models.note import WorkNote
from app.models.user import User


def get_event(db, event_id):
    return db.get(ScheduleEvent, event_id)


def get_note(db, note_id):
    return db.get(WorkNote, note_id)


def get_user(db, user_id):
    return db.get(User, user_id)


def add(db, obj):
    db.add(obj)
    db.flush()


def remove(db, obj):
    db.delete(obj)
    db.flush()


def delete_event_children(db, event_id):
    db.execute(delete(WorkNote).where(WorkNote.ma_su_kien == event_id))
    db.execute(delete(EventAllowedViewer).where(EventAllowedViewer.ma_su_kien == event_id))
    db.flush()


def _overlap_condition(start, end):
    tz = func.coalesce(ScheduleEvent.mui_gio, 'Asia/Ho_Chi_Minh')
    day_start = func.timezone(tz, ScheduleEvent.ngay_bat_dau.cast(DateTime))
    day_end = func.timezone(tz, (ScheduleEvent.ngay_ket_thuc + 1).cast(DateTime))
    return or_(
        (ScheduleEvent.gio_bat_dau < end) & (ScheduleEvent.gio_ket_thuc > start),
        (day_start < end) & (day_end > start),
    )


def list_events(db, user_id, start, end):
    overlap = _overlap_condition(start, end)
    return db.scalars(select(ScheduleEvent).where(
        ScheduleEvent.ma_nguoi_tao == user_id, ScheduleEvent.ma_nhom.is_(None),
        ScheduleEvent.ngay_xoa.is_(None), overlap).order_by(ScheduleEvent.ma_su_kien)).all()


def list_group_events(db, group_id, start, end):
    overlap = _overlap_condition(start, end)
    return db.scalars(select(ScheduleEvent).where(
        ScheduleEvent.ma_nhom == group_id,
        ScheduleEvent.ngay_xoa.is_(None),
        overlap).order_by(ScheduleEvent.ma_su_kien)).all()


def list_notes(db, user_id, event_id):
    events = select(ScheduleEvent.ma_su_kien).where(
        ScheduleEvent.ma_nguoi_tao == user_id, ScheduleEvent.ma_nhom.is_(None), ScheduleEvent.ngay_xoa.is_(None))
    stmt = select(WorkNote).where(WorkNote.ma_nguoi_viet == user_id, WorkNote.ma_nhom.is_(None),
        or_(WorkNote.ma_su_kien.is_(None), WorkNote.ma_su_kien.in_(events)))
    if event_id is not None:
        stmt = stmt.where(WorkNote.ma_su_kien == event_id)
    return db.scalars(stmt.order_by(WorkNote.ma_ghi_chu)).all()


def list_group_notes(db, group_id):
    return db.scalars(
        select(WorkNote)
        .where(WorkNote.ma_nhom == group_id)
        .order_by(WorkNote.ma_ghi_chu)
    ).all()


def list_event_notes(db, event_id):
    return db.scalars(
        select(WorkNote)
        .where(WorkNote.ma_su_kien == event_id)
        .order_by(WorkNote.ma_ghi_chu)
    ).all()


def list_events_for_sync_push(
    db, *, user_id: int, group_id: int | None
) -> list[ScheduleEvent]:
    pending_statuses = (
        TrangThaiDongBo.NoiBo,
        TrangThaiDongBo.ChoDongBo,
        TrangThaiDongBo.LoiDongBo,
    )
    stmt = select(ScheduleEvent).where(
        ScheduleEvent.trang_thai_dong_bo.in_(pending_statuses)
    )
    if group_id is None:
        stmt = stmt.where(
            ScheduleEvent.ma_nguoi_tao == user_id,
            ScheduleEvent.ma_nhom.is_(None),
        )
    else:
        stmt = stmt.where(ScheduleEvent.ma_nhom == group_id)
    return list(db.scalars(stmt.order_by(ScheduleEvent.ma_su_kien)).all())


def find_event_by_google_id(
    db, calendar_id: str, google_event_id: str
) -> ScheduleEvent | None:
    return db.scalar(
        select(ScheduleEvent).where(
            ScheduleEvent.ma_lich_google == calendar_id,
            ScheduleEvent.ma_su_kien_google == google_event_id,
        )
    )
