"""Router quản lý nhóm, chia sẻ lịch chung và thành viên (API-11 đến API-15)."""
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import CurrentUser, get_current_user
from app.schemas.event import EventDto, SetEventViewersRequest
from app.schemas.group import (
    AddMemberRequest,
    CreateGroupRequest,
    GroupDto,
    GroupMemberDto,
    UpdateGroupRequest,
    UpdateSharingRequest,
)
from app.services.task import group_schedule
from app.services.task import groups as task
from app.services.utility.errors import error_responses

router = APIRouter(tags=["Groups"])
Db = Annotated[Session, Depends(get_db)]
User = Annotated[CurrentUser, Depends(get_current_user)]
GroupId = Annotated[int, Path(alias="maNhom", gt=0)]
MemberId = Annotated[int, Path(alias="maND", gt=0)]
EventId = Annotated[int, Path(alias="maSuKien", gt=0)]


@router.get(
    "/groups",
    response_model=list[GroupDto],
    responses=error_responses(401),
    operation_id="listGroups",
    openapi_extra={"x-task-service": ["TSK-07"], "x-use-case": ["1.4.5", "1.4.7"]},
)
def list_groups(user: User, db: Db):
    return task.list_groups(db, user.user_id)


@router.post(
    "/groups",
    response_model=GroupDto,
    status_code=201,
    responses=error_responses(400, 401),
    operation_id="createGroup",
    openapi_extra={"x-task-service": ["TSK-07"], "x-use-case": ["1.4.7"]},
)
def create_group(request: CreateGroupRequest, user: User, db: Db):
    return task.create_group(db, user.user_id, request)


@router.put(
    "/groups/{maNhom}",
    response_model=GroupDto,
    responses=error_responses(400, 401, 403, 404),
    operation_id="updateGroup",
    openapi_extra={"x-task-service": ["TSK-07"], "x-use-case": ["1.4.7"]},
)
def update_group(group_id: GroupId, request: UpdateGroupRequest, user: User, db: Db):
    return task.update_group(db, user.user_id, group_id, request)


@router.delete(
    "/groups/{maNhom}",
    status_code=204,
    responses=error_responses(400, 401, 403, 404),
    operation_id="deleteGroup",
    openapi_extra={"x-task-service": ["TSK-07"], "x-use-case": ["1.4.7"]},
)
def delete_group(group_id: GroupId, user: User, db: Db):
    task.delete_group(db, user.user_id, group_id)
    return Response(status_code=204)


@router.patch(
    "/groups/{maNhom}/sharing",
    response_model=GroupDto,
    responses=error_responses(400, 401, 403, 404),
    operation_id="updateGroupSharing",
    openapi_extra={"x-task-service": ["TSK-10"], "x-use-case": ["1.4.10"]},
)
def update_group_sharing(group_id: GroupId, request: UpdateSharingRequest, user: User, db: Db):
    return task.update_sharing(db, user.user_id, group_id, request)


@router.get(
    "/groups/{maNhom}/members",
    response_model=list[GroupMemberDto],
    responses=error_responses(400, 401, 403, 404),
    operation_id="listGroupMembers",
    openapi_extra={"x-task-service": ["TSK-08"], "x-use-case": ["1.4.8"]},
)
def list_group_members(group_id: GroupId, user: User, db: Db):
    return task.list_members(db, user.user_id, group_id)


@router.post(
    "/groups/{maNhom}/members",
    response_model=GroupMemberDto,
    status_code=201,
    responses=error_responses(400, 401, 403, 404, 409),
    operation_id="addGroupMember",
    openapi_extra={"x-task-service": ["TSK-08"], "x-use-case": ["1.4.8"]},
)
def add_group_member(group_id: GroupId, request: AddMemberRequest, user: User, db: Db):
    return task.add_member(db, user.user_id, group_id, request)


@router.delete(
    "/groups/{maNhom}/members/{maND}",
    status_code=204,
    responses=error_responses(400, 401, 403, 404, 409),
    operation_id="removeGroupMember",
    openapi_extra={"x-task-service": ["TSK-08"], "x-use-case": ["1.4.8"]},
)
def remove_group_member(group_id: GroupId, member_id: MemberId, user: User, db: Db):
    task.remove_member(db, user.user_id, group_id, member_id)
    return Response(status_code=204)


@router.put(
    "/events/{maSuKien}/viewers",
    response_model=EventDto,
    responses=error_responses(400, 401, 403, 404, 422),
    operation_id="setEventViewers",
    openapi_extra={"x-task-service": ["TSK-10"], "x-use-case": ["1.4.10"]},
)
def set_event_viewers(event_id: EventId, request: SetEventViewersRequest, user: User, db: Db):
    return group_schedule.set_event_viewers(db, user.user_id, event_id, request)
