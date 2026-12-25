"""Endpoint dùng chung cho lịch/ghi chú cá nhân, lịch/ghi chú nhóm và phân quyền người xem."""
from typing import Annotated
from fastapi import APIRouter, Depends, Path, Query, Response
from pydantic import AwareDatetime
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.dependencies import CurrentUser, get_current_user
from app.schemas.event import CreateEventRequest, EventDto, SetEventViewersRequest, UpdateEventRequest
from app.schemas.note import CreateNoteRequest, NoteDto, UpdateNoteRequest
from app.services.entity import personal as personal_entity
from app.services.task import group_schedule
from app.services.task import personal as task
from app.services.utility.errors import AppError, error_responses

router = APIRouter(tags=['Personal'])
Db = Annotated[Session, Depends(get_db)]
User = Annotated[CurrentUser, Depends(get_current_user)]
EventId = Annotated[int, Path(alias='maSuKien', gt=0)]
NoteId = Annotated[int, Path(alias='maGhiChu', gt=0)]


def _active_event_or_404(db: Session, event_id: int):
    event = personal_entity.get_event(db, event_id)
    if event is None or event.ngay_xoa is not None:
        raise AppError(404)
    return event


def _note_or_404(db: Session, note_id: int):
    note = personal_entity.get_note(db, note_id)
    if note is None:
        raise AppError(404)
    return note


@router.post('/events', response_model=EventDto, status_code=201, responses=error_responses(400, 401, 403, 404, 422), operation_id='createEvent', openapi_extra={'x-task-service': ['TSK-02', 'TSK-09'], 'x-use-case': ['1.4.2', '1.4.9']})
def create_event(request: CreateEventRequest, user: User, db: Db):
    if request.ma_nhom is not None:
        return group_schedule.create_group_event(db, user.user_id, request)
    return task.create_event(db, user.user_id, request)


@router.get('/events', response_model=list[EventDto], responses=error_responses(400, 401, 403, 404, 422), operation_id='listEvents', openapi_extra={'x-task-service': ['TSK-02', 'TSK-05'], 'x-use-case': ['1.4.2', '1.4.5']})
def list_events(user: User, db: Db, start: Annotated[AwareDatetime, Query(alias='from')], end: Annotated[AwareDatetime, Query(alias='to')], ma_nhom: int | None = Query(default=None, gt=0, alias='maNhom')):
    if ma_nhom is not None:
        return group_schedule.list_group_events(db, user.user_id, ma_nhom, start, end)
    return task.list_events(db, user.user_id, start, end)


@router.get('/events/{maSuKien}', response_model=EventDto, responses=error_responses(400, 401, 403, 404), operation_id='getEvent', openapi_extra={'x-task-service': ['TSK-02', 'TSK-05'], 'x-use-case': ['1.4.2', '1.4.5']})
def get_event(event_id: EventId, user: User, db: Db):
    event = _active_event_or_404(db, event_id)
    if event.ma_nhom is not None:
        return group_schedule.get_group_event(db, user.user_id, event)
    return task.event_for_user(db, user.user_id, event_id)


@router.put('/events/{maSuKien}', response_model=EventDto, responses=error_responses(400, 401, 403, 404, 422), operation_id='updateEvent', openapi_extra={'x-task-service': ['TSK-02', 'TSK-09'], 'x-use-case': ['1.4.2', '1.4.9']})
def update_event(event_id: EventId, request: UpdateEventRequest, user: User, db: Db):
    event = _active_event_or_404(db, event_id)
    if event.ma_nhom is not None:
        return group_schedule.update_group_event(db, user.user_id, event, request)
    return task.update_event(db, user.user_id, event_id, request)


@router.delete('/events/{maSuKien}', status_code=204, responses=error_responses(400, 401, 403, 404), operation_id='deleteEvent', openapi_extra={'x-task-service': ['TSK-02', 'TSK-09'], 'x-use-case': ['1.4.2', '1.4.9']})
def delete_event(event_id: EventId, user: User, db: Db):
    event = _active_event_or_404(db, event_id)
    if event.ma_nhom is not None:
        group_schedule.delete_group_event(db, user.user_id, event)
    else:
        task.delete_event(db, user.user_id, event_id)
    return Response(status_code=204)


@router.put('/events/{maSuKien}/viewers', response_model=EventDto, responses=error_responses(400, 401, 403, 404, 422), operation_id='setEventViewers', openapi_extra={'x-task-service': ['TSK-10'], 'x-use-case': ['1.4.10']})
def set_event_viewers(event_id: EventId, request: SetEventViewersRequest, user: User, db: Db):
    return group_schedule.set_event_viewers(db, user.user_id, event_id, request)


@router.post('/notes', response_model=NoteDto, status_code=201, responses=error_responses(400, 401, 403, 404), operation_id='createNote', openapi_extra={'x-task-service': ['TSK-03', 'TSK-09'], 'x-use-case': ['1.4.3', '1.4.9']})
def create_note(request: CreateNoteRequest, user: User, db: Db):
    if request.ma_nhom is not None:
        return group_schedule.create_group_note(db, user.user_id, request)
    if request.ma_su_kien is not None:
        event = _active_event_or_404(db, request.ma_su_kien)
        if event.ma_nhom is not None:
            return group_schedule.create_group_note(db, user.user_id, request, event=event)
    return task.create_note(db, user.user_id, request)


@router.get('/notes', response_model=list[NoteDto], responses=error_responses(400, 401, 403, 404), operation_id='listNotes', openapi_extra={'x-task-service': ['TSK-03', 'TSK-05'], 'x-use-case': ['1.4.3', '1.4.5']})
def list_notes(user: User, db: Db, ma_su_kien: int | None = Query(default=None, gt=0, alias='maSuKien'), ma_nhom: int | None = Query(default=None, gt=0, alias='maNhom')):
    if ma_nhom is not None and ma_su_kien is not None:
        raise AppError(400)
    if ma_nhom is not None:
        return group_schedule.list_group_notes(db, user.user_id, ma_nhom)
    if ma_su_kien is not None:
        event = _active_event_or_404(db, ma_su_kien)
        if event.ma_nhom is not None:
            return group_schedule.list_group_event_notes(db, user.user_id, event)
    return task.list_notes(db, user.user_id, ma_su_kien, ma_nhom)


@router.put('/notes/{maGhiChu}', response_model=NoteDto, responses=error_responses(400, 401, 403, 404), operation_id='updateNote', openapi_extra={'x-task-service': ['TSK-03', 'TSK-09'], 'x-use-case': ['1.4.3', '1.4.9']})
def update_note(note_id: NoteId, request: UpdateNoteRequest, user: User, db: Db):
    note = _note_or_404(db, note_id)
    if note.ma_nhom is not None:
        return group_schedule.update_group_note(db, user.user_id, note, note.ma_nhom, request)
    if note.ma_su_kien is not None:
        event = _active_event_or_404(db, note.ma_su_kien)
        if event.ma_nhom is not None:
            return group_schedule.update_group_note(db, user.user_id, note, event.ma_nhom, request)
    return task.update_note(db, user.user_id, note_id, request)


@router.delete('/notes/{maGhiChu}', status_code=204, responses=error_responses(400, 401, 403, 404), operation_id='deleteNote', openapi_extra={'x-task-service': ['TSK-03', 'TSK-09'], 'x-use-case': ['1.4.3', '1.4.9']})
def delete_note(note_id: NoteId, user: User, db: Db):
    note = _note_or_404(db, note_id)
    if note.ma_nhom is not None:
        group_schedule.delete_group_note(db, user.user_id, note, note.ma_nhom)
    elif note.ma_su_kien is not None:
        event = _active_event_or_404(db, note.ma_su_kien)
        if event.ma_nhom is not None:
            group_schedule.delete_group_note(db, user.user_id, note, event.ma_nhom)
        else:
            task.delete_note(db, user.user_id, note_id)
    else:
        task.delete_note(db, user.user_id, note_id)
    return Response(status_code=204)
