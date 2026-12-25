"""Router đồng bộ hai chiều với Google Calendar (API-16)."""
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import CurrentUser, get_current_user
from app.schemas.sync import SyncRequest, SyncResultDto
from app.services.task import sync as sync_task
from app.services.utility.errors import error_responses

router = APIRouter(tags=["Sync"])
Db = Annotated[Session, Depends(get_db)]
User = Annotated[CurrentUser, Depends(get_current_user)]


@router.post(
    "/sync/google",
    response_model=SyncResultDto,
    status_code=200,
    responses=error_responses(400, 401, 403, 404, 409, 502),
    operation_id="syncGoogleCalendar",
    openapi_extra={"x-task-service": ["TSK-04"], "x-use-case": ["1.4.4"]},
)
def sync_google_calendar(request: SyncRequest, user: User, db: Db):
    return sync_task.sync_google(db, user.user_id, request)
