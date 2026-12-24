"""Module 4.6 — Adapter tích hợp Google Calendar API v3 (Calendars, Events, Batch Sync & ACL)."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta
from enum import Enum
import json
import logging
from pathlib import Path
import threading
from typing import Any, Callable, Literal, NoReturn

from google.auth.exceptions import GoogleAuthError
from google.oauth2 import service_account
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from httplib2.error import HttpLib2Error
from pydantic import SecretStr

from app.core.config import settings
from app.services.utility.errors import AppError

logger = logging.getLogger(__name__)

CALENDAR_SCOPES = ["https://www.googleapis.com/auth/calendar"]
TRANSPORT_ERRORS = (GoogleAuthError, HttpLib2Error, OSError)
GOOGLE_ERRORS = (HttpError, *TRANSPORT_ERRORS)
AclRole = Literal["none", "freeBusyReader", "reader", "writer", "owner"]
AclScopeType = Literal["default", "user", "group", "domain"]
VisibilityType = Literal["default", "public", "private"]
SendUpdatesType = Literal["all", "externalOnly", "none"]

VALID_ACL_ROLES = {"none", "freeBusyReader", "reader", "writer", "owner"}
VALID_SCOPE_TYPES = {"default", "user", "group", "domain"}


class SyncTokenExpiredError(Exception):
    """Báo hiệu Google syncToken đã hết hạn (HTTP 410) — Task cần đồng bộ lại toàn bộ."""


class _Description(Enum):
    UNSET = "unset"


@dataclass(slots=True)
class CalendarEventPayload:
    """Dữ liệu sự kiện dùng chung giữa tầng Task và Google Calendar API v3.

    Chỉ truyền đúng 1 cặp:
    - Sự kiện cả ngày: (ngay_bat_dau, ngay_ket_thuc), tính cả ngày cuối theo quy ước DB nhóm.
    - Sự kiện theo giờ: (gio_bat_dau, gio_ket_thuc), bắt buộc có múi giờ (tzinfo).
    """

    tieu_de: str
    # PATCH bỏ qua nếu không truyền, xóa mô tả nếu truyền None.
    mo_ta: str | None | _Description = _Description.UNSET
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


def build_google_event_body(payload: CalendarEventPayload, *, patch: bool = False) -> dict[str, Any]:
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

    if isinstance(payload.mo_ta, str):
        body["description"] = payload.mo_ta
    elif patch and payload.mo_ta is None:
        body["description"] = ""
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
        client_factory: Callable[[], Any] | None = None,
    ) -> None:
        raw_path = str(service_account_file).strip() if service_account_file else ""
        self._service_account_file = Path(raw_path) if raw_path else None
        self._default_timezone = default_timezone
        self._enabled = enabled
        self._client_factory = client_factory
        self._local = threading.local()

    def _get_service(self) -> Any:
        if not self._enabled:
            logger.warning("LOI_GOOGLE op=init reason=disabled")
            raise AppError("LOI_GOOGLE")

        service = getattr(self._local, "service", None)
        if service is not None:
            return service

        # Mỗi luồng dùng client riêng. Không đổi danh tính nếu OAuth gặp lỗi.
        try:
            if self._client_factory is not None:
                service = self._client_factory()
            elif self._service_account_file is not None:
                info = json.loads(self._service_account_file.read_text(encoding="utf-8-sig"))
                if not isinstance(info, dict) or info.get("type") != "service_account":
                    raise AppError("LOI_GOOGLE")
                credentials = service_account.Credentials.from_service_account_info(
                    info, scopes=CALENDAR_SCOPES)
                service = build("calendar", "v3", credentials=credentials, cache_discovery=False)
            else:
                raise AppError("LOI_GOOGLE")
        except (*GOOGLE_ERRORS, ValueError, TypeError, KeyError) as err:
            self._handle_google_error("init", err)
        self._local.service = service
        return service

    @staticmethod
    def _status_from_http_error(err: HttpError) -> int | None:
        return getattr(getattr(err, "resp", None), "status", None)

    def _handle_google_error(self, operation: str, err: Exception) -> NoReturn:
        status = self._status_from_http_error(err) if isinstance(err, HttpError) else None
        if status == 410 and operation == "events.list":
            raise SyncTokenExpiredError() from None
        logger.warning(
            "LOI_GOOGLE op=%s status=%s type=%s",
            operation,
            status,
            type(err).__name__,
        )
        raise AppError("LOI_GOOGLE") from None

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
        except GOOGLE_ERRORS as err:
            self._handle_google_error("calendars.insert", err)

    def delete_calendar(self, calendar_id: str) -> None:
        try:
            self._get_service().calendars().delete(calendarId=calendar_id).execute()
        except HttpError as err:
            if self._status_from_http_error(err) in {404, 410}:
                return
            self._handle_google_error("calendars.delete", err)
        except TRANSPORT_ERRORS as err:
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
        except GOOGLE_ERRORS as err:
            self._handle_google_error("events.insert", err)

    def get_event(self, calendar_id: str, event_id: str) -> dict[str, Any]:
        try:
            return self._get_service().events().get(calendarId=calendar_id, eventId=event_id).execute()
        except GOOGLE_ERRORS as err:
            self._handle_google_error("events.get", err)

    def update_event(
        self,
        calendar_id: str,
        event_id: str,
        payload: CalendarEventPayload,
        send_updates: SendUpdatesType = "none",
    ) -> dict[str, Any]:
        body = build_google_event_body(payload, patch=True)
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
        except GOOGLE_ERRORS as err:
            self._handle_google_error("events.patch", err)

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
        except TRANSPORT_ERRORS as err:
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
            "singleEvents": single_events,
        }
        if sync_token:
            # Giữ cùng singleEvents với lần đầu, bỏ các giới hạn thời gian.
            params["syncToken"] = sync_token
        else:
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
        except GOOGLE_ERRORS as err:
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
            (str(local_key), google_event_id, build_google_event_body(payload, patch=bool(google_event_id)))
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
            except GOOGLE_ERRORS as err:
                self._handle_google_error("events.batch", err)

        return results

    # ---------------- ACL (Phân quyền chia sẻ lịch) ----------------

    def list_acl_rules(self, calendar_id: str) -> list[dict[str, Any]]:
        rules = []
        params = {"calendarId": calendar_id}
        try:
            acl = self._get_service().acl()
            while True:
                resp = acl.list(**params).execute()
                rules.extend(resp.get("items", []))
                if not resp.get("nextPageToken"):
                    return rules
                params["pageToken"] = resp["nextPageToken"]
        except GOOGLE_ERRORS as err:
            self._handle_google_error("acl.list", err)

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
        except GOOGLE_ERRORS as err:
            self._handle_google_error("acl.insert", err)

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
        except GOOGLE_ERRORS as err:
            self._handle_google_error("acl.patch", err)

    def revoke_acl(self, calendar_id: str, rule_id: str) -> None:
        try:
            self._get_service().acl().delete(calendarId=calendar_id, ruleId=rule_id).execute()
        except HttpError as err:
            if self._status_from_http_error(err) in {404, 410}:
                return
            self._handle_google_error("acl.delete", err)
        except TRANSPORT_ERRORS as err:
            self._handle_google_error("acl.delete", err)


def get_google_calendar_adapter(*, refresh_token: SecretStr) -> GoogleCalendarAdapterService:
    """Một adapter cho đúng người dùng OAuth trong lần đồng bộ hiện tại."""
    def create_client():
        if not settings.GOOGLE_CLIENT_ID or not settings.GOOGLE_CLIENT_SECRET:
            raise AppError("LOI_GOOGLE")
        credentials = Credentials(
            token=None,
            refresh_token=refresh_token.get_secret_value(),
            token_uri="https://oauth2.googleapis.com/token",
            client_id=settings.GOOGLE_CLIENT_ID,
            client_secret=settings.GOOGLE_CLIENT_SECRET.get_secret_value(),
            scopes=CALENDAR_SCOPES,
        )
        return build("calendar", "v3", credentials=credentials, cache_discovery=False)

    return GoogleCalendarAdapterService(
        client_factory=create_client,
        default_timezone=settings.GOOGLE_CALENDAR_DEFAULT_TZ,
        enabled=settings.GOOGLE_SYNC_ENABLED,
    )


def get_service_account_adapter() -> GoogleCalendarAdapterService:
    """Chỉ gọi tường minh với lịch đã cấp quyền cho tài khoản dịch vụ."""
    return GoogleCalendarAdapterService(
        service_account_file=settings.GOOGLE_SERVICE_ACCOUNT_FILE,
        default_timezone=settings.GOOGLE_CALENDAR_DEFAULT_TZ,
        enabled=settings.GOOGLE_SYNC_ENABLED,
    )
