"""Nghiệp vụ lịch cá nhân. Giao dịch do Task quản lý."""
from datetime import datetime, timezone
from app.models.enums import CheDoXem, TrangThaiDongBo
from app.models.event import ScheduleEvent
from app.models.note import WorkNote
from app.services.entity import personal as entity
from app.services.utility.date_time import check_time_order
from app.services.utility.errors import AppError


def event_for_user(db, user_id, event_id):
    event = entity.get_event(db, event_id)
    if event is None or event.ngay_xoa is not None:
        raise AppError(404)
    if event.ma_nhom is not None or event.ma_nguoi_tao != user_id:
        raise AppError(403)
    return event


def note_for_user(db, user_id, note_id):
    note = entity.get_note(db, note_id)
    if note is None:
        raise AppError(404)
    if note.ma_nhom is not None or note.ma_nguoi_viet != user_id:
        raise AppError(403)
    if note.ma_su_kien is not None:
        event_for_user(db, user_id, note.ma_su_kien)
    return note


def commit(db):
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise


def mark_pending(db, user_id, event):
    if entity.get_user(db, user_id).ma_tk_google:
        event.trang_thai_dong_bo = TrangThaiDongBo.ChoDongBo


def create_event(db, user_id, request):
    if request.ma_nhom is not None or request.che_do_xem not in (None, CheDoXem.RiengTu) or request.danh_sach_nguoi_xem:
        raise AppError(403)
    check_time_order(request)
    values = request.model_dump(exclude={'ma_nhom', 'che_do_xem', 'danh_sach_nguoi_xem'})
    event = ScheduleEvent(ma_nguoi_tao=user_id, che_do_xem=CheDoXem.RiengTu, **values)
    mark_pending(db, user_id, event)
    try:
        entity.add(db, event)
        commit(db)
    except Exception:
        db.rollback()
        raise
    db.refresh(event)
    return event


def list_events(db, user_id, start, end):
    if end <= start:
        raise AppError('THU_TU_THOI_GIAN_KHONG_HOP_LE')
    return entity.list_events(db, user_id, start, end)


def update_event(db, user_id, event_id, request):
    event = event_for_user(db, user_id, event_id)
    if request.che_do_xem not in (None, CheDoXem.RiengTu) or request.danh_sach_nguoi_xem:
        raise AppError(403)
    try:
        values = request.model_dump(exclude_unset=True, exclude={'che_do_xem', 'danh_sach_nguoi_xem'})
        if 'gio_bat_dau' in values:
            event.ngay_bat_dau = event.ngay_ket_thuc = None
        if 'ngay_bat_dau' in values:
            event.gio_bat_dau = event.gio_ket_thuc = None
        for name, value in values.items():
            setattr(event, name, value)
        check_time_order(event)
        mark_pending(db, user_id, event)
        commit(db)
        db.refresh(event)
        return event
    except Exception:
        db.rollback()
        raise


def delete_event(db, user_id, event_id):
    event = event_for_user(db, user_id, event_id)
    event.ngay_xoa = datetime.now(timezone.utc)
    mark_pending(db, user_id, event)
    try:
        entity.delete_event_children(db, event_id)
        commit(db)
    except Exception:
        db.rollback()
        raise


def create_note(db, user_id, request):
    if request.ma_nhom is not None:
        raise AppError(403)
    if request.ma_su_kien is not None:
        event_for_user(db, user_id, request.ma_su_kien)
    note = WorkNote(ma_nguoi_viet=user_id, ma_su_kien=request.ma_su_kien, noi_dung=request.noi_dung)
    try:
        entity.add(db, note)
        commit(db)
    except Exception:
        db.rollback()
        raise
    db.refresh(note)
    return note


def list_notes(db, user_id, event_id, group_id):
    if group_id is not None:
        raise AppError(403)
    if event_id is not None:
        event_for_user(db, user_id, event_id)
    return entity.list_notes(db, user_id, event_id)


def update_note(db, user_id, note_id, request):
    note = note_for_user(db, user_id, note_id)
    note.noi_dung = request.noi_dung
    commit(db)
    db.refresh(note)
    return note


def delete_note(db, user_id, note_id):
    try:
        entity.remove(db, note_for_user(db, user_id, note_id))
        commit(db)
    except Exception:
        db.rollback()
        raise
