"""4.2 import các lớp ORM tại đây để Alembic nhận diện metadata."""
from app.models.event import EventAllowedViewer, ScheduleEvent
from app.models.group import Group, GroupMember
from app.models.note import WorkNote
from app.models.sync_log import GoogleSyncLog
from app.models.user import User
from app.models.auth_session import AuthSession, GoogleOAuthState
