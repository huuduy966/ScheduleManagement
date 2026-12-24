from datetime import date, datetime, timedelta, timezone
from unittest.mock import MagicMock

from googleapiclient.errors import HttpError
import httplib2
import pytest

from app.services.utility.errors import AppError
from app.services.utility.google_calendar_adapter import (
    CalendarEventPayload,
    GoogleCalendarAdapterService,
    SyncTokenExpiredError,
    build_google_event_body,
    google_end_date_to_inclusive,
)


def _http_error(status: int) -> HttpError:
    return HttpError(httplib2.Response({"status": str(status)}), b"{}")


def test_all_day_event_adds_one_day_and_converts_back():
    payload = CalendarEventPayload(
        tieu_de="Họp nhóm cả ngày",
        ngay_bat_dau=date(2026, 12, 25),
        ngay_ket_thuc=date(2026, 12, 25),
    )
    body = build_google_event_body(payload)
    assert body["start"] == {"date": "2026-12-25"}
    assert body["end"] == {"date": "2026-12-26"}
    assert google_end_date_to_inclusive(body["end"]["date"]) == date(2026, 12, 25)


def test_timed_event_rejects_invalid_order():
    tz = timezone(timedelta(hours=7))
    payload = CalendarEventPayload(
        tieu_de="Sai giờ",
        gio_bat_dau=datetime(2026, 12, 25, 10, 0, tzinfo=tz),
        gio_ket_thuc=datetime(2026, 12, 25, 9, 0, tzinfo=tz),
    )
    with pytest.raises(AppError) as exc_info:
        build_google_event_body(payload)
    assert exc_info.value.code == "THU_TU_THOI_GIAN_KHONG_HOP_LE"


def test_rejects_mixing_date_and_datetime_or_missing_tz():
    tz = timezone(timedelta(hours=7))
    mixed = CalendarEventPayload(
        tieu_de="Trộn kiểu",
        ngay_bat_dau=date(2026, 12, 25),
        gio_ket_thuc=datetime(2026, 12, 25, 10, 0, tzinfo=tz),
    )
    with pytest.raises(AppError) as exc_info:
        build_google_event_body(mixed)
    assert exc_info.value.code == "DU_LIEU_KHONG_HOP_LE"

    naive = CalendarEventPayload(
        tieu_de="Thiếu múi giờ",
        gio_bat_dau=datetime(2026, 12, 25, 9, 0),
        gio_ket_thuc=datetime(2026, 12, 25, 10, 0),
    )
    with pytest.raises(AppError) as exc_info:
        build_google_event_body(naive)
    assert exc_info.value.code == "DU_LIEU_KHONG_HOP_LE"


def test_restricted_event_sets_private_and_deduplicates_attendees():
    payload = CalendarEventPayload(
        tieu_de="Lịch giới hạn",
        ngay_bat_dau=date(2026, 12, 25),
        ngay_ket_thuc=date(2026, 12, 26),
        visibility="private",
        email_nguoi_xem=["A@gmail.com", "a@gmail.com", "b@gmail.com"],
    )
    body = build_google_event_body(payload)
    assert body["visibility"] == "private"
    assert body["attendees"] == [{"email": "a@gmail.com"}, {"email": "b@gmail.com"}]


def test_disabled_adapter_raises_loi_google():
    adapter = GoogleCalendarAdapterService(enabled=False)
    with pytest.raises(AppError) as exc_info:
        adapter.list_acl_rules("cal-123")
    assert exc_info.value.code == "LOI_GOOGLE"


def test_grant_acl_and_revoke_404_is_idempotent():
    fake_service = MagicMock()
    fake_service.acl().insert().execute.return_value = {"id": "user:member@gmail.com", "role": "reader"}
    fake_service.acl().delete().execute.side_effect = _http_error(404)

    adapter = GoogleCalendarAdapterService(enabled=True, client_factory=lambda: fake_service)
    rule = adapter.grant_acl("cal-123", role="reader", scope_type="user", scope_value="Member@Gmail.com")
    assert rule["role"] == "reader"
    fake_service.acl().insert.assert_called_with(
        calendarId="cal-123",
        body={"role": "reader", "scope": {"type": "user", "value": "member@gmail.com"}},
        sendNotifications=False,
    )
    # 404 khi revoke không được ném lỗi
    adapter.revoke_acl("cal-123", "user:missing@gmail.com")


def test_list_events_raises_sync_token_expired_on_410():
    fake_service = MagicMock()
    fake_service.events().list().execute.side_effect = _http_error(410)

    adapter = GoogleCalendarAdapterService(enabled=True, client_factory=lambda: fake_service)
    with pytest.raises(SyncTokenExpiredError):
        adapter.list_events("cal-123", sync_token="old-token")


def test_batch_upsert_events_empty_and_mixed_results():
    fake_service = MagicMock()

    def _fake_batch(callback):
        batch = MagicMock()
        added = []
        batch.add.side_effect = lambda req, request_id: added.append(request_id)

        def _exec():
            callback(added[0], {"id": "g-1"}, None)
            callback(added[1], None, _http_error(503))

        batch.execute.side_effect = _exec
        return batch

    fake_service.new_batch_http_request.side_effect = _fake_batch

    adapter = GoogleCalendarAdapterService(enabled=True, client_factory=lambda: fake_service)
    assert adapter.batch_upsert_events("cal-123", []) == []

    p = CalendarEventPayload(
        tieu_de="Sự kiện batch",
        ngay_bat_dau=date(2026, 12, 25),
        ngay_ket_thuc=date(2026, 12, 25),
    )
    res = adapter.batch_upsert_events("cal-123", [("1", None, p), ("2", "g-old", p)])
    assert len(res) == 2
    assert res[0].success is True and res[0].response == {"id": "g-1"}
    assert res[1].success is False and res[1].status_code == 503