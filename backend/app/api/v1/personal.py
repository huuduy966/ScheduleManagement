"""Endpoint dùng chung cho lịch/ghi chú cá nhân và lịch/ghi chú nhóm."""
from typing import Annotated
from fastapi import APIRouter, Depends, Path, Query, Response
from pydantic import AwareDatetime
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.dependencies import CurrentUser, get_current_user
from app.schemas.event import CreateEventRequest, EventDto, UpdateEventRequest
from app.schemas.note import CreateNoteRequest, NoteDto, UpdateNoteRequest
from app.services.task import group_schedule
from app.services.task import personal as task
from app.services.utility.errors import error_responses

router = APIRouter(tags=['Personal'])
Db = Annotated[Session, Depends(get_db)]
User = Annotated[CurrentUser, Depends(get_current_user)]
EventId = Annotated[int, Path(alias='maSuKien', gt=0)]
NoteId = Annotated[int, Path(alias='maGhiChu', gt=0)]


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
    return group_schedule.dispatch_get_event(db, user.user_id, event_id)


@router.put('/events/{maSuKien}', response_model=EventDto, responses=error_responses(400, 401, 403, 404, 422), operation_id='updateEvent', openapi_extra={'x-task-service': ['TSK-02', 'TSK-09'], 'x-use-case': ['1.4.2', '1.4.9']})
def update_event(event_id: EventId, request: UpdateEventRequest, user: User, db: Db):
    return group_schedule.dispatch_update_event(db, user.user_id, event_id, request)


@router.delete('/events/{maSuKien}', status_code=204, responses=error_responses(400, 401, 403, 404), operation_id='deleteEvent', openapi_extra={'x-task-service': ['TSK-02', 'TSK-09'], 'x-use-case': ['1.4.2', '1.4.9']})
def delete_event(event_id: EventId, user: User, db: Db):
    group_schedule.dispatch_delete_event(db, user.user_id, event_id)
    return Response(status_code=204)


@router.post('/notes', response_model=NoteDto, status_code=201, responses=error_responses(400, 401, 403, 404), operation_id='createNote', openapi_extra={'x-task-service': ['TSK-03', 'TSK-09'], 'x-use-case': ['1.4.3', '1.4.9']})
def create_note(request: CreateNoteRequest, user: User, db: Db):
    return group_schedule.dispatch_create_note(db, user.user_id, request)


@router.get('/notes', response_model=list[NoteDto], responses=error_responses(400, 401, 403, 404), operation_id='listNotes', openapi_extra={'x-task-service': ['TSK-03', 'TSK-05'], 'x-use-case': ['1.4.3', '1.4.5']})
def list_notes(user: User, db: Db, ma_su_kien: int | None = Query(default=None, gt=0, alias='maSuKien'), ma_nhom: int | None = Query(default=None, gt=0, alias='maNhom')):
    return group_schedule.dispatch_list_notes(db, user.user_id, ma_su_kien, ma_nhom)


@router.put('/notes/{maGhiChu}', response_model=NoteDto, responses=error_responses(400, 401, 403, 404), operation_id='updateNote', openapi_extra={'x-task-service': ['TSK-03', 'TSK-09'], 'x-use-case': ['1.4.3', '1.4.9']})
def update_note(note_id: NoteId, request: UpdateNoteRequest, user: User, db: Db):
    return group_schedule.dispatch_update_note(db, user.user_id, note_id, request)


@router.delete('/notes/{maGhiChu}', status_code=204, responses=error_responses(400, 401, 403, 404), operation_id='deleteNote', openapi_extra={'x-task-service': ['TSK-03', 'TSK-09'], 'x-use-case': ['1.4.3', '1.4.9']})
def delete_note(note_id: NoteId, user: User, db: Db):
    group_schedule.dispatch_delete_note(db, user.user_id, note_id)
    return Response(status_code=204)
