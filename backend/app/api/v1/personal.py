"""Contract 2.3.2 for personal events and notes; group ACL is separate."""
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from pydantic import AwareDatetime
from sqlalchemy import DateTime, delete, func, or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import CurrentUser, get_current_user
from app.models.enums import CheDoXem, TrangThaiDongBo
from app.models.event import EventAllowedViewer, ScheduleEvent
from app.models.note import WorkNote
from app.models.user import User as UserModel
from app.schemas.contract import EventCreate, EventResponse, EventUpdate, NoteCreate, NoteResponse, NoteUpdate
from app.services.utility.errors import AppError, error_responses

router = APIRouter(tags=['Personal'])
Db = Annotated[Session, Depends(get_db)]
User = Annotated[CurrentUser, Depends(get_current_user)]
FIELDS = {'title': 'tieu_de', 'description': 'mo_ta', 'start_time': 'gio_bat_dau',
          'end_time': 'gio_ket_thuc', 'start_date': 'ngay_bat_dau', 'end_date': 'ngay_ket_thuc',
          'time_zone': 'mui_gio'}


def personal_event(db: Session, user_id: int, event_id: int) -> ScheduleEvent:
    event = db.get(ScheduleEvent, event_id)
    if event is None or event.ngay_xoa is not None:
        raise AppError(404)
    if event.ma_nhom is not None or event.ma_nguoi_tao != user_id:
        raise AppError(403)
    return event


def personal_note(db: Session, user_id: int, note_id: int) -> WorkNote:
    note = db.get(WorkNote, note_id)
    if note is None:
        raise AppError(404)
    if note.ma_nhom is not None or note.ma_nguoi_viet != user_id:
        raise AppError(403)
    if note.ma_su_kien is not None:
        personal_event(db, user_id, note.ma_su_kien)
    return note


def mark_pending(db: Session, user_id: int, event: ScheduleEvent):
    user = db.get(UserModel, user_id)
    if user.ma_tk_google:
        event.trang_thai_dong_bo = TrangThaiDongBo.ChoDongBo


@router.post('/events', response_model=EventResponse, status_code=201, responses=error_responses(401, 422),
             operation_id='createEvent', openapi_extra={'x-task-service': ['TSK-02'], 'x-use-case': ['1.4.2']})
def create_event(request: EventCreate, user: User, db: Db):
    values = {target: getattr(request, source) for source, target in FIELDS.items()}
    values['mui_gio'] = values['mui_gio'] or 'Asia/Ho_Chi_Minh'
    obj = ScheduleEvent(ma_nguoi_tao=user.user_id, che_do_xem=CheDoXem.RiengTu, **values)
    mark_pending(db, user.user_id, obj)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.get('/events', response_model=list[EventResponse], responses=error_responses(401, 422),
            operation_id='listEvents', openapi_extra={'x-task-service': ['TSK-02'], 'x-use-case': ['1.4.2']})
def list_events(user: User, db: Db, start: Annotated[AwareDatetime, Query(alias='from')],
                end: Annotated[AwareDatetime, Query(alias='to')]):
    if end <= start:
        raise AppError(422)
    tz = func.coalesce(ScheduleEvent.mui_gio, 'Asia/Ho_Chi_Minh')
    # All-day end date is inclusive: translate the following midnight in the event's own zone to UTC.
    all_day_start = func.timezone(tz, ScheduleEvent.ngay_bat_dau.cast(DateTime))
    all_day_end = func.timezone(tz, (ScheduleEvent.ngay_ket_thuc + 1).cast(DateTime))
    overlap = or_((ScheduleEvent.gio_bat_dau < end) & (ScheduleEvent.gio_ket_thuc > start),
                  (all_day_start < end) & (all_day_end > start))
    return db.scalars(select(ScheduleEvent).where(
        ScheduleEvent.ma_nguoi_tao == user.user_id, ScheduleEvent.ma_nhom.is_(None),
        ScheduleEvent.ngay_xoa.is_(None), overlap).order_by(ScheduleEvent.ma_su_kien)).all()


@router.get('/events/{event_id}', response_model=EventResponse, responses=error_responses(401, 403, 404),
            operation_id='getEvent', openapi_extra={'x-task-service': ['TSK-02'], 'x-use-case': ['1.4.2']})
def get_event(event_id: int, user: User, db: Db):
    return personal_event(db, user.user_id, event_id)


@router.put('/events/{event_id}', response_model=EventResponse, responses=error_responses(401, 403, 404, 422),
            operation_id='updateEvent', openapi_extra={'x-task-service': ['TSK-02'], 'x-use-case': ['1.4.2']})
def update_event(event_id: int, request: EventUpdate, user: User, db: Db):
    event = personal_event(db, user.user_id, event_id)
    changes = request.model_dump(exclude_unset=True, exclude={'view_mode'})
    if 'start_time' in changes:
        event.ngay_bat_dau = event.ngay_ket_thuc = None
    if 'start_date' in changes:
        event.gio_bat_dau = event.gio_ket_thuc = None
    if 'time_zone' in changes and changes['time_zone'] is None:
        changes['time_zone'] = 'Asia/Ho_Chi_Minh'
    for field, value in changes.items():
        setattr(event, FIELDS[field], value)
    mark_pending(db, user.user_id, event)
    db.commit()
    db.refresh(event)
    return event


@router.delete('/events/{event_id}', status_code=204, responses=error_responses(401, 403, 404),
               operation_id='deleteEvent', openapi_extra={'x-task-service': ['TSK-02'], 'x-use-case': ['1.4.2']})
def delete_event(event_id: int, user: User, db: Db):
    event = personal_event(db, user.user_id, event_id)
    event.ngay_xoa = datetime.now(timezone.utc)
    mark_pending(db, user.user_id, event)
    db.execute(delete(WorkNote).where(WorkNote.ma_su_kien == event_id))
    db.execute(delete(EventAllowedViewer).where(EventAllowedViewer.ma_su_kien == event_id))
    db.commit()
    return Response(status_code=204)


@router.post('/notes', response_model=NoteResponse, status_code=201, responses=error_responses(401, 403, 404, 422),
             operation_id='createNote', openapi_extra={'x-task-service': ['TSK-03'], 'x-use-case': ['1.4.3']})
def create_note(request: NoteCreate, user: User, db: Db):
    if request.group_id is not None:
        raise AppError(403)
    if request.event_id is not None:
        personal_event(db, user.user_id, request.event_id)
    note = WorkNote(ma_nguoi_viet=user.user_id, ma_su_kien=request.event_id, noi_dung=request.content)
    db.add(note)
    db.commit()
    db.refresh(note)
    return note


@router.get('/notes', response_model=list[NoteResponse], responses=error_responses(401, 403, 404, 422),
            operation_id='listNotes', openapi_extra={'x-task-service': ['TSK-03'], 'x-use-case': ['1.4.3']})
def list_notes(user: User, db: Db, event_id: int | None = Query(default=None, gt=0),
               group_id: int | None = Query(default=None, gt=0)):
    if group_id is not None:
        raise AppError(403)
    if event_id is not None:
        personal_event(db, user.user_id, event_id)
    personal_events = select(ScheduleEvent.ma_su_kien).where(
        ScheduleEvent.ma_nguoi_tao == user.user_id, ScheduleEvent.ma_nhom.is_(None),
        ScheduleEvent.ngay_xoa.is_(None))
    stmt = select(WorkNote).where(WorkNote.ma_nguoi_viet == user.user_id, WorkNote.ma_nhom.is_(None),
                                  or_(WorkNote.ma_su_kien.is_(None), WorkNote.ma_su_kien.in_(personal_events)))
    if event_id is not None:
        stmt = stmt.where(WorkNote.ma_su_kien == event_id)
    return db.scalars(stmt.order_by(WorkNote.ma_ghi_chu)).all()


@router.put('/notes/{note_id}', response_model=NoteResponse, responses=error_responses(401, 403, 404, 422),
            operation_id='updateNote', openapi_extra={'x-task-service': ['TSK-03'], 'x-use-case': ['1.4.3']})
def update_note(note_id: int, request: NoteUpdate, user: User, db: Db):
    note = personal_note(db, user.user_id, note_id)
    note.noi_dung = request.content
    db.commit()
    db.refresh(note)
    return note


@router.delete('/notes/{note_id}', status_code=204, responses=error_responses(401, 403, 404),
               operation_id='deleteNote', openapi_extra={'x-task-service': ['TSK-03'], 'x-use-case': ['1.4.3']})
def delete_note(note_id: int, user: User, db: Db):
    db.delete(personal_note(db, user.user_id, note_id))
    db.commit()
    return Response(status_code=204)
