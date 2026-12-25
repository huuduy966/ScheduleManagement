"""TSK-05, TSK-09 và phần phân quyền sự kiện của TSK-10 (Selective ACL)."""
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.enums import CheDoXem, TrangThaiDongBo
from app.models.event import ScheduleEvent
from app.models.group import Group
from app.models.note import WorkNote
from app.schemas.event import (
    CreateEventRequest,
    EventDto,
    SetEventViewersRequest,
    UpdateEventRequest,
)
from app.schemas.note import CreateNoteRequest, UpdateNoteRequest
from app.services.entity import event_viewers as viewer_entity
from app.services.entity import group_members as member_entity
from app.services.entity import personal as event_entity
from app.services.task import personal as personal_task
from app.services.task.groups import require_group, require_leader
from app.services.utility.date_time import check_time_order
from app.services.utility.errors import AppError


def _to_event_dto(event: ScheduleEvent, viewer_ids: list[int] | None) -> EventDto:
    dto = EventDto.model_validate(event)
    dto.danh_sach_nguoi_xem = viewer_ids
    return dto


def _mark_pending(db: Session, user_id: int, event: ScheduleEvent) -> None:
    user = event_entity.get_user(db, user_id)
    if user is not None and user.ma_tk_google:
        event.trang_thai_dong_bo = TrangThaiDongBo.ChoDongBo


def _require_membership(db: Session, user_id: int, group_id: int) -> tuple[Group, bool]:
    group = require_group(db, group_id)
    is_leader = group.ma_truong_nhom == user_id
    if not is_leader and not member_entity.is_member(db, group_id, user_id):
        raise AppError(403)
    return group, is_leader


def _validate_viewers(db: Session, group_id: int, user_ids: list[int]) -> list[int]:
    unique_ids = list(dict.fromkeys(user_ids))
    member_ids = member_entity.list_member_ids(db, group_id)
    if any(uid not in member_ids for uid in unique_ids):
        raise AppError("NGUOI_XEM_KHONG_THUOC_NHOM")
    return unique_ids


def _can_view_event(
    db: Session, group: Group, is_leader: bool, user_id: int, event: ScheduleEvent
) -> bool:
    if is_leader:
        return True
    if event.che_do_xem == CheDoXem.CongKhai:
        return bool(group.mo_lich_chung)
    if event.che_do_xem == CheDoXem.GioiHan:
        return viewer_entity.is_allowed_viewer(db, event.ma_su_kien, user_id)
    return False


def list_group_events(
    db: Session, user_id: int, group_id: int, start: datetime, end: datetime
) -> list[EventDto]:
    if end <= start:
        raise AppError("THU_TU_THOI_GIAN_KHONG_HOP_LE")
    group, is_leader = _require_membership(db, user_id, group_id)
    events = event_entity.list_group_events(db, group_id, start, end)
    if is_leader:
        viewers_map = viewer_entity.list_viewer_ids_by_event_ids(
            db, [event.ma_su_kien for event in events]
        )
        return [_to_event_dto(event, viewers_map.get(event.ma_su_kien, [])) for event in events]
    allowed_ids = viewer_entity.list_allowed_event_ids(db, group_id, user_id)
    visible = [
        event
        for event in events
        if (event.che_do_xem == CheDoXem.CongKhai and group.mo_lich_chung)
        or (event.che_do_xem == CheDoXem.GioiHan and event.ma_su_kien in allowed_ids)
    ]
    return [_to_event_dto(event, None) for event in visible]


def get_group_event(db: Session, user_id: int, event: ScheduleEvent) -> EventDto:
    group, is_leader = _require_membership(db, user_id, event.ma_nhom)
    if not _can_view_event(db, group, is_leader, user_id, event):
        raise AppError(403)
    viewer_ids = viewer_entity.list_viewer_ids(db, event.ma_su_kien) if is_leader else None
    return _to_event_dto(event, viewer_ids)


def create_group_event(
    db: Session, user_id: int, request: CreateEventRequest
) -> EventDto:
    group = require_leader(db, user_id, request.ma_nhom)
    check_time_order(request)
    che_do = request.che_do_xem or CheDoXem.CongKhai
    if che_do == CheDoXem.RiengTu:
        raise AppError(400)
    if che_do == CheDoXem.GioiHan:
        if not request.danh_sach_nguoi_xem:
            raise AppError(422)
        viewer_ids = _validate_viewers(db, group.ma_nhom, request.danh_sach_nguoi_xem)
    else:
        viewer_ids = []
    values = request.model_dump(exclude={"ma_nhom", "che_do_xem", "danh_sach_nguoi_xem"})
    event = ScheduleEvent(
        ma_nguoi_tao=user_id,
        ma_nhom=group.ma_nhom,
        che_do_xem=che_do,
        **values,
    )
    _mark_pending(db, user_id, event)
    try:
        event_entity.add(db, event)
        if viewer_ids:
            viewer_entity.replace_viewers(db, event.ma_su_kien, group.ma_nhom, viewer_ids)
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(event)
    return _to_event_dto(event, viewer_ids)


def update_group_event(
    db: Session, user_id: int, event: ScheduleEvent, request: UpdateEventRequest
) -> EventDto:
    group = require_leader(db, user_id, event.ma_nhom)
    if request.che_do_xem == CheDoXem.RiengTu:
        raise AppError(422)
    target_mode = request.che_do_xem or event.che_do_xem
    new_viewers: list[int] | None = None
    clear_viewers = False

    if target_mode == CheDoXem.CongKhai:
        clear_viewers = True
    elif target_mode == CheDoXem.GioiHan:
        if request.che_do_xem == CheDoXem.GioiHan:
            if not request.danh_sach_nguoi_xem:
                raise AppError(422)
            new_viewers = _validate_viewers(db, group.ma_nhom, request.danh_sach_nguoi_xem)
        elif "danh_sach_nguoi_xem" in request.model_fields_set:
            if not request.danh_sach_nguoi_xem:
                raise AppError(422)
            new_viewers = _validate_viewers(db, group.ma_nhom, request.danh_sach_nguoi_xem)

    try:
        event.tieu_de = request.tieu_de
        event.gio_bat_dau, event.gio_ket_thuc = request.gio_bat_dau, request.gio_ket_thuc
        event.ngay_bat_dau, event.ngay_ket_thuc = request.ngay_bat_dau, request.ngay_ket_thuc
        if "mo_ta" in request.model_fields_set:
            event.mo_ta = request.mo_ta
        if "mui_gio" in request.model_fields_set:
            event.mui_gio = request.mui_gio
        event.che_do_xem = target_mode
        check_time_order(event)
        _mark_pending(db, user_id, event)
        if clear_viewers:
            viewer_entity.delete_by_event(db, event.ma_su_kien)
        elif new_viewers is not None:
            viewer_entity.replace_viewers(db, event.ma_su_kien, group.ma_nhom, new_viewers)
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(event)
    final_viewers = [] if clear_viewers else viewer_entity.list_viewer_ids(db, event.ma_su_kien)
    return _to_event_dto(event, final_viewers)


def delete_group_event(db: Session, user_id: int, event: ScheduleEvent) -> None:
    require_leader(db, user_id, event.ma_nhom)
    event.ngay_xoa = datetime.now(timezone.utc)
    _mark_pending(db, user_id, event)
    try:
        event_entity.delete_event_children(db, event.ma_su_kien)
        db.commit()
    except Exception:
        db.rollback()
        raise


def set_event_viewers(
    db: Session, user_id: int, event_id: int, request: SetEventViewersRequest
) -> EventDto:
    event = event_entity.get_event(db, event_id)
    if event is None or event.ngay_xoa is not None:
        raise AppError(404)
    if event.ma_nhom is None:
        raise AppError("KHONG_PHAI_SU_KIEN_NHOM")
    require_leader(db, user_id, event.ma_nhom)
    try:
        if request.che_do_xem == CheDoXem.CongKhai:
            event.che_do_xem = CheDoXem.CongKhai
            viewer_entity.delete_by_event(db, event.ma_su_kien)
            final_viewers: list[int] = []
        else:
            if not request.danh_sach_ma_nd:
                raise AppError(422)
            final_viewers = _validate_viewers(db, event.ma_nhom, request.danh_sach_ma_nd)
            event.che_do_xem = CheDoXem.GioiHan
            viewer_entity.replace_viewers(db, event.ma_su_kien, event.ma_nhom, final_viewers)
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(event)
    return _to_event_dto(event, final_viewers)


def create_group_note(
    db: Session,
    user_id: int,
    request: CreateNoteRequest,
    event: ScheduleEvent | None = None,
) -> WorkNote:
    if request.ma_nhom is not None:
        require_leader(db, user_id, request.ma_nhom)
        note = WorkNote(
            ma_nguoi_viet=user_id,
            ma_nhom=request.ma_nhom,
            noi_dung=request.noi_dung,
        )
    elif event is not None and event.ma_nhom is not None:
        require_leader(db, user_id, event.ma_nhom)
        note = WorkNote(
            ma_nguoi_viet=user_id,
            ma_su_kien=event.ma_su_kien,
            noi_dung=request.noi_dung,
        )
    else:
        raise AppError(400)
    try:
        event_entity.add(db, note)
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(note)
    return note


def list_group_notes(db: Session, user_id: int, group_id: int) -> list[WorkNote]:
    _require_membership(db, user_id, group_id)
    return event_entity.list_group_notes(db, group_id)


def list_group_event_notes(db: Session, user_id: int, event: ScheduleEvent) -> list[WorkNote]:
    get_group_event(db, user_id, event)
    return event_entity.list_event_notes(db, event.ma_su_kien)


def update_group_note(
    db: Session,
    user_id: int,
    note: WorkNote,
    group_id: int,
    request: UpdateNoteRequest,
) -> WorkNote:
    require_leader(db, user_id, group_id)
    try:
        note.noi_dung = request.noi_dung
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(note)
    return note


def delete_group_note(db: Session, user_id: int, note: WorkNote, group_id: int) -> None:
    require_leader(db, user_id, group_id)
    try:
        event_entity.remove(db, note)
        db.commit()
    except Exception:
        db.rollback()
        raise


def _active_event_or_404(db: Session, event_id: int) -> ScheduleEvent:
    event = event_entity.get_event(db, event_id)
    if event is None or event.ngay_xoa is not None:
        raise AppError(404)
    return event


def _note_or_404(db: Session, note_id: int) -> WorkNote:
    note = event_entity.get_note(db, note_id)
    if note is None:
        raise AppError(404)
    return note


def dispatch_get_event(db: Session, user_id: int, event_id: int):
    event = _active_event_or_404(db, event_id)
    if event.ma_nhom is not None:
        return get_group_event(db, user_id, event)
    return personal_task.event_for_user(db, user_id, event_id)


def dispatch_update_event(db: Session, user_id: int, event_id: int, request: UpdateEventRequest):
    event = _active_event_or_404(db, event_id)
    if event.ma_nhom is not None:
        return update_group_event(db, user_id, event, request)
    return personal_task.update_event(db, user_id, event_id, request)


def dispatch_delete_event(db: Session, user_id: int, event_id: int) -> None:
    event = _active_event_or_404(db, event_id)
    if event.ma_nhom is not None:
        delete_group_event(db, user_id, event)
    else:
        personal_task.delete_event(db, user_id, event_id)


def dispatch_create_note(db: Session, user_id: int, request: CreateNoteRequest) -> WorkNote:
    if request.ma_nhom is not None:
        return create_group_note(db, user_id, request)
    if request.ma_su_kien is not None:
        event = _active_event_or_404(db, request.ma_su_kien)
        if event.ma_nhom is not None:
            return create_group_note(db, user_id, request, event=event)
    return personal_task.create_note(db, user_id, request)


def dispatch_list_notes(
    db: Session, user_id: int, event_id: int | None, group_id: int | None
) -> list[WorkNote]:
    if group_id is not None and event_id is not None:
        raise AppError(400)
    if group_id is not None:
        return list_group_notes(db, user_id, group_id)
    if event_id is not None:
        event = _active_event_or_404(db, event_id)
        if event.ma_nhom is not None:
            return list_group_event_notes(db, user_id, event)
    return personal_task.list_notes(db, user_id, event_id, group_id)


def dispatch_update_note(
    db: Session, user_id: int, note_id: int, request: UpdateNoteRequest
) -> WorkNote:
    note = _note_or_404(db, note_id)
    if note.ma_nhom is not None:
        return update_group_note(db, user_id, note, note.ma_nhom, request)
    if note.ma_su_kien is not None:
        event = _active_event_or_404(db, note.ma_su_kien)
        if event.ma_nhom is not None:
            return update_group_note(db, user_id, note, event.ma_nhom, request)
    return personal_task.update_note(db, user_id, note_id, request)


def dispatch_delete_note(db: Session, user_id: int, note_id: int) -> None:
    note = _note_or_404(db, note_id)
    if note.ma_nhom is not None:
        delete_group_note(db, user_id, note, note.ma_nhom)
    elif note.ma_su_kien is not None:
        event = _active_event_or_404(db, note.ma_su_kien)
        if event.ma_nhom is not None:
            delete_group_note(db, user_id, note, event.ma_nhom)
        else:
            personal_task.delete_note(db, user_id, note_id)
    else:
        personal_task.delete_note(db, user_id, note_id)
