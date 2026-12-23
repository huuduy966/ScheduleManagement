"""Module 4.6 — Adapter tích hợp Google Calendar API v3 (Calendars, Events, Batch Sync & ACL)."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta
import logging
from pathlib import Path
import threading
from typing import Any, Literal

from google.oauth2 import service_account
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

from app.core.config import settings
from app.services.utility.errors import AppError

logger = logging.getLogger(__name__)

CALENDAR_SCOPES = ["https://www.googleapis.com/auth/calendar"]
AclRole = Literal["none", "freeBusyReader", "reader", "writer", "owner"]
AclScopeType = Literal["default", "user", "group", "domain"]
VisibilityType = Literal["default", "public", "private"]
SendUpdatesType = Literal["all", "externalOnly", "none"]

VALID_ACL_ROLES = {"none", "freeBusyReader", "reader", "writer", "owner"}
VALID_SCOPE_TYPES = {"default", "user", "group", "domain"}


class SyncTokenExpiredError(Exception):
    """Báo hiệu Google syncToken đã hết hạn (HTTP 410) — Task cần đồng bộ lại toàn bộ."""


@dataclass(slots=True)
class CalendarEventPayload:
    """Dữ liệu sự kiện dùng chung giữa tầng Task và Google Calendar API v3.

    Chỉ truyền đúng 1 cặp:
    - Sự kiện cả ngày: (ngay_bat_dau, ngay_ket_thuc), tính cả ngày cuối theo quy ước DB nhóm.
    - Sự kiện theo giờ: (gio_bat_dau, gio_ket_thuc), bắt buộc có múi giờ (tzinfo).
    """

    tieu_de: str
    mo_ta: str | None = None
    dia_diem: str | None = None
    ngay_bat_dau: date | None = None
    ngay_ket_thuc: date | None = None
    gio_bat_dau: datetime | None = None
    gio_ket_thuc: datetime | None = None
    mui_gio: str = "Asia/Ho_Chi_Minh"
    visibility: VisibilityType = "default"
    email_nguoi_xem: list[str] | None = None
    recurrence_rules: list[str] | None = None  # Ví dụ: ["RRULE:FREQ=WEEKLY;COUNT=4"]
    guests_can_see_other_guests: bool = False


@dataclass(slots=True)
class BatchItemResult:
    """Kết quả từng mục khi đồng bộ theo lô để Task cập nhật GoogleSyncLogs."""

    request_id: str
    success: bool
    response: dict[str, Any] | None = None
    status_code: int | None = None
    error_type: str | None = None


def build_google_event_body(payload: CalendarEventPayload) -> dict[str, Any]:
    """Chuyển CalendarEventPayload sang JSON body chuẩn của Google Calendar API v3."""
    has_dates = payload.ngay_bat_dau is not None or payload.ngay_ket_thuc is not None
    has_datetimes = payload.gio_bat_dau is not None or payload.gio_ket_thuc is not None

    if has_dates and has_datetimes:
        raise AppError("DU_LIEU_KHONG_HOP_LE")
    if not has_dates and not has_datetimes:
        raise AppError("DU_LIEU_KHONG_HOP_LE")

    body: dict[str, Any] = {
        "summary": payload.tieu_de,
        "visibility": payload.visibility,
        "guestsCanSeeOtherGuests": payload.guests_can_see_other_guests,
    }

    if payload.mo_ta is not None:
        body["description"] = payload.mo_ta
    if payload.dia_diem is not None:
        body["location"] = payload.dia_diem

    if has_dates:
        if payload.ngay_bat_dau is None or payload.ngay_ket_thuc is None:
            raise AppError("DU_LIEU_KHONG_HOP_LE")
        if payload.ngay_ket_thuc < payload.ngay_bat_dau:
            raise AppError("THU_TU_THOI_GIAN_KHONG_HOP_LE")
        # Quy ước nhóm: 25/12–25/12 hợp lệ trong DB; gửi Google phải đổi end.date thành 26/12
        exclusive_end = payload.ngay_ket_thuc + timedelta(days=1)
        body["start"] = {"date": payload.ngay_bat_dau.isoformat()}
        body["end"] = {"date": exclusive_end.isoformat()}
    else:
        if payload.gio_bat_dau is None or payload.gio_ket_thuc is None:
            raise AppError("DU_LIEU_KHONG_HOP_LE")
        if payload.gio_bat_dau.tzinfo is None or payload.gio_ket_thuc.tzinfo is None:
            raise AppError("DU_LIEU_KHONG_HOP_LE")
        if payload.gio_ket_thuc <= payload.gio_bat_dau:
            raise AppError("THU_TU_THOI_GIAN_KHONG_HOP_LE")
        body["start"] = {
            "dateTime": payload.gio_bat_dau.isoformat(),
            "timeZone": payload.mui_gio,
        }
        body["end"] = {
            "dateTime": payload.gio_ket_thuc.isoformat(),
            "timeZone": payload.mui_gio,
        }

    # Phân biệt None (không chạm attendees khi patch) với [] (xóa hết attendees)
    if payload.email_nguoi_xem is not None:
        unique_emails = list(
            dict.fromkeys(e.strip().lower() for e in payload.email_nguoi_xem if e.strip())
        )
        body["attendees"] = [{"email": email} for email in unique_emails]

    if payload.recurrence_rules is not None:
        body["recurrence"] = payload.recurrence_rules

    return body


def google_end_date_to_inclusive(raw_end_date: str) -> date:
    """Chuyển end.date (exclusive) từ Google về ngày kết thúc inclusive lưu trong DB."""
    return date.fromisoformat(raw_end_date) - timedelta(days=1)


class GoogleCalendarAdapterService:
    """Adapter tích hợp Google Calendar API v3 (Calendars, Events, Batch Sync & ACL)."""

    def __init__(
        self,
        service_account_file: str | Path | None = None,
        default_timezone: str = "Asia/Ho_Chi_Minh",
        enabled: bool = True,
        client_factory: Any | None = None,  # Bơm fake client khi chạy pytest
    ) -> None:
        raw_path = str(service_account_file).strip() if service_account_file else ""
        self._service_account_file = Path(raw_path) if raw_path else None
        self._default_timezone = default_timezone
        self._enabled = enabled
        self._client_factory = client_factory
        self._credentials: Any | None = None
        self._local = threading.local()

    def _get_service(self) -> Any:
        if not self._enabled:
            logger.warning("LOI_GOOGLE op=init reason=disabled")
            raise AppError("LOI_GOOGLE")

        if self._client_factory is not None:
            return self._client_factory()

        service = getattr(self._local, "service", None)
        if service is not None:
            return service

        if self._service_account_file is None or not self._service_account_file.is_file():
            logger.warning("LOI_GOOGLE op=init reason=missing_credentials_file")
            raise AppError("LOI_GOOGLE")

        if self._credentials is None:
            self._credentials = service_account.Credentials.from_service_account_file(
                str(self._service_account_file),
                scopes=CALENDAR_SCOPES,
            )

        # Tách service theo thread vì httplib2 không thread-safe trong router def của FastAPI
        service = build("calendar", "v3", credentials=self._credentials, cache_discovery=False)
        self._local.service = service
        return service

    @staticmethod
    def _status_from_http_error(err: HttpError) -> int | None:
        return getattr(getattr(err, "resp", None), "status", None)

    def _handle_google_error(self, operation: str, err: Exception) -> None:
        status = self._status_from_http_error(err) if isinstance(err, HttpError) else None
        if status == 410 and operation == "events.list":
            raise SyncTokenExpiredError() from err
        logger.warning(
            "LOI_GOOGLE op=%s status=%s type=%s",
            operation,
            status,
            type(err).__name__,
        )
        raise AppError("LOI_GOOGLE") from err

    # ---------------- Calendars ----------------

    def create_shared_calendar(
        self,
        summary: str,
        description: str | None = None,
        timezone: str | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {
            "summary": summary,
            "timeZone": timezone or self._default_timezone,
        }
        if description is not None:
            body["description"] = description
        try:
            return self._get_service().calendars().insert(body=body).execute()
        except (HttpError, OSError, TimeoutError) as err:
            self._handle_google_error("calendars.insert", err)
            raise

    def delete_calendar(self, calendar_id: str) -> None:
        try:
            self._get_service().calendars().delete(calendarId=calendar_id).execute()
        except HttpError as err:
            if self._status_from_http_error(err) in {404, 410}:
                return
            self._handle_google_error("calendars.delete", err)
        except (OSError, TimeoutError) as err:
            self._handle_google_error("calendars.delete", err)

    # ---------------- Events ----------------

    def create_event(
        self,
        calendar_id: str,
        payload: CalendarEventPayload,
        send_updates: SendUpdatesType = "none",
    ) -> dict[str, Any]:
        body = build_google_event_body(payload)
        try:
            return (
                self._get_service()
                .events()
                .insert(calendarId=calendar_id, body=body, sendUpdates=send_updates)
                .execute()
            )
        except (HttpError, OSError, TimeoutError) as err:
            self._handle_google_error("events.insert", err)
            raise

    def get_event(self, calendar_id: str, event_id: str) -> dict[str, Any]:
        try:
            return self._get_service().events().get(calendarId=calendar_id, eventId=event_id).execute()
        except (HttpError, OSError, TimeoutError) as err:
            self._handle_google_error("events.get", err)
            raise

    def update_event(
        self,
        calendar_id: str,
        event_id: str,
        payload: CalendarEventPayload,
        send_updates: SendUpdatesType = "none",
    ) -> dict[str, Any]:
        body = build_google_event_body(payload)
        try:
            return (
                self._get_service()
                .events()
                .patch(
                    calendarId=calendar_id,
                    eventId=event_id,
                    body=body,
                    sendUpdates=send_updates,
                )
                .execute()
            )
        except (HttpError, OSError, TimeoutError) as err:
            self._handle_google_error("events.patch", err)
            raise

    def delete_event(
        self,
        calendar_id: str,
        event_id: str,
        send_updates: SendUpdatesType = "none",
    ) -> None:
        try:
            self._get_service().events().delete(
                calendarId=calendar_id,
                eventId=event_id,
                sendUpdates=send_updates,
            ).execute()
        except HttpError as err:
            if self._status_from_http_error(err) in {404, 410}:
                return
            self._handle_google_error("events.delete", err)
        except (OSError, TimeoutError) as err:
            self._handle_google_error("events.delete", err)

    def list_events(
        self,
        calendar_id: str,
        *,
        time_min: datetime | None = None,
        time_max: datetime | None = None,
        sync_token: str | None = None,
        single_events: bool = False,
        show_deleted: bool = False,
        max_results: int = 250,
    ) -> tuple[list[dict[str, Any]], str | None]:
        """Lấy toàn bộ các trang events và trả kèm nextSyncToken (nếu có)."""
        params: dict[str, Any] = {
            "calendarId": calendar_id,
            "maxResults": max_results,
            "showDeleted": show_deleted or bool(sync_token),
        }
        if sync_token:
            # Google không cho ghép syncToken cùng timeMin/timeMax/singleEvents/orderBy
            params["syncToken"] = sync_token
        else:
            params["singleEvents"] = single_events
            if time_min is not None:
                if time_min.tzinfo is None:
                    raise AppError("DU_LIEU_KHONG_HOP_LE")
                params["timeMin"] = time_min.isoformat()
            if time_max is not None:
                if time_max.tzinfo is None:
                    raise AppError("DU_LIEU_KHONG_HOP_LE")
                params["timeMax"] = time_max.isoformat()

        items: list[dict[str, Any]] = []
        page_token: str | None = None
        next_sync_token: str | None = None

        try:
            events_api = self._get_service().events()
            while True:
                if page_token:
                    params["pageToken"] = page_token
                resp = events_api.list(**params).execute()
                items.extend(resp.get("items", []))
                page_token = resp.get("nextPageToken")
                if not page_token:
                    next_sync_token = resp.get("nextSyncToken")
                    break
        except (HttpError, OSError, TimeoutError) as err:
            self._handle_google_error("events.list", err)

        return items, next_sync_token

    # ---------------- Batch Sync ----------------

    def batch_upsert_events(
        self,
        calendar_id: str,
        operations: list[tuple[str, str | None, CalendarEventPayload]],
        chunk_size: int = 25,
    ) -> list[BatchItemResult]:
        """Đồng bộ theo lô (tối đa 50 request/lô theo giới hạn Google Calendar API v3)."""
        if not 1 <= chunk_size <= 50:
            raise AppError("DU_LIEU_KHONG_HOP_LE")
        if not operations:
            return []

        # Kiểm tra toàn bộ dữ liệu trước khi gọi mạng để tránh gửi dở dang
        prepared = [
            (str(local_key), google_event_id, build_google_event_body(payload))
            for local_key, google_event_id, payload in operations
        ]

        results: list[BatchItemResult] = []
        service = self._get_service()

        def _callback(request_id: str, response: Any, exception: Exception | None) -> None:
            if exception is not None:
                status = (
                    self._status_from_http_error(exception)
                    if isinstance(exception, HttpError)
                    else None
                )
                results.append(
                    BatchItemResult(
                        request_id=request_id,
                        success=False,
                        status_code=status,
                        error_type=type(exception).__name__,
                    )
                )
            else:
                results.append(
                    BatchItemResult(
                        request_id=request_id,
                        success=True,
                        response=response,
                        status_code=200,
                    )
                )

        for i in range(0, len(prepared), chunk_size):
            batch = service.new_batch_http_request(callback=_callback)
            for local_key, google_event_id, body in prepared[i : i + chunk_size]:
                if google_event_id:
                    req = service.events().patch(
                        calendarId=calendar_id,
                        eventId=google_event_id,
                        body=body,
                        sendUpdates="none",
                    )
                else:
                    req = service.events().insert(
                        calendarId=calendar_id,
                        body=body,
                        sendUpdates="none",
                    )
                batch.add(req, request_id=local_key)

            try:
                batch.execute()
            except (HttpError, OSError, TimeoutError) as err:
                self._handle_google_error("events.batch", err)

        return results

    # ---------------- ACL (Phân quyền chia sẻ lịch) ----------------

    def list_acl_rules(self, calendar_id: str) -> list[dict[str, Any]]:
        try:
            resp = self._get_service().acl().list(calendarId=calendar_id).execute()
            return resp.get("items", [])
        except (HttpError, OSError, TimeoutError) as err:
            self._handle_google_error("acl.list", err)
            raise

    def grant_acl(
        self,
        calendar_id: str,
        role: AclRole,
        scope_type: AclScopeType = "user",
        scope_value: str | None = None,
        send_notifications: bool = False,
    ) -> dict[str, Any]:
        if role not in VALID_ACL_ROLES or scope_type not in VALID_SCOPE_TYPES:
            raise AppError("DU_LIEU_KHONG_HOP_LE")
        if scope_type != "default" and (not scope_value or not scope_value.strip()):
            raise AppError("DU_LIEU_KHONG_HOP_LE")

        scope: dict[str, str] = {"type": scope_type}
        if scope_type != "default" and scope_value:
            scope["value"] = scope_value.strip().lower()

        body = {"role": role, "scope": scope}
        try:
            return (
                self._get_service()
                .acl()
                .insert(
                    calendarId=calendar_id,
                    body=body,
                    sendNotifications=send_notifications,
                )
                .execute()
            )
        except (HttpError, OSError, TimeoutError) as err:
            self._handle_google_error("acl.insert", err)
            raise

    def update_acl_role(self, calendar_id: str, rule_id: str, role: AclRole) -> dict[str, Any]:
        if role not in VALID_ACL_ROLES:
            raise AppError("DU_LIEU_KHONG_HOP_LE")
        try:
            return (
                self._get_service()
                .acl()
                .patch(calendarId=calendar_id, ruleId=rule_id, body={"role": role})
                .execute()
            )
        except (HttpError, OSError, TimeoutError) as err:
            self._handle_google_error("acl.patch", err)
            raise

    def revoke_acl(self, calendar_id: str, rule_id: str) -> None:
        try:
            self._get_service().acl().delete(calendarId=calendar_id, ruleId=rule_id).execute()
        except HttpError as err:
            if self._status_from_http_error(err) in {404, 410}:
                return
            self._handle_google_error("acl.delete", err)
        except (OSError, TimeoutError) as err:
            self._handle_google_error("acl.delete", err)


def get_google_calendar_adapter() -> GoogleCalendarAdapterService:
    """Khởi tạo adapter từ biến môi trường trong app.core.config.settings."""
    return GoogleCalendarAdapterService(
        service_account_file=settings.GOOGLE_SERVICE_ACCOUNT_FILE,
        default_timezone=settings.GOOGLE_CALENDAR_DEFAULT_TZ,
        enabled=settings.GOOGLE_SYNC_ENABLED,
    )