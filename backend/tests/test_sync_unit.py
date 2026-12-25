"""Kiểm thử đơn vị cho TSK-04 (không cần PostgreSQL hay Google thật)."""
from datetime import date, datetime, timezone
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from app.core.config import settings
from app.models.enums import CheDoXem, TrangThaiDongBo
from app.schemas.sync import SyncRequest
from app.services.task import google_oauth, sync as sync_task
from app.services.utility.errors import AppError
from app.services.utility.google_calendar_adapter import SyncTokenExpiredError


def test_parse_google_event_all_day_and_timed_and_invalid():
    all_day = sync_task._parse_google_event(
        {
            "summary": "  Nghỉ lễ  ",
            "description": "Ghi chú",
            "start": {"date": "2026-12-31"},
            "end": {"date": "2027-01-02"},
            "etag": '"e1"',
            "updated": "2026-12-25T10:00:00Z",
        },
        "Asia/Ho_Chi_Minh",
    )
    assert all_day["tieu_de"] == "Nghỉ lễ"
    assert all_day["ngay_bat_dau"] == date(2026, 12, 31)
    assert all_day["ngay_ket_thuc"] == date(2027, 1, 1)
    assert all_day["gio_bat_dau"] is None
    assert all_day["etag"] == '"e1"'

    timed = sync_task._parse_google_event(
        {
            "summary": "Họp",
            "start": {"dateTime": "2026-12-25T09:00:00+07:00", "timeZone": "Asia/Ho_Chi_Minh"},
            "end": {"dateTime": "2026-12-25T10:30:00+07:00", "timeZone": "Asia/Ho_Chi_Minh"},
        },
        "Asia/Ho_Chi_Minh",
    )
    assert timed["gio_bat_dau"].isoformat() == "2026-12-25T09:00:00+07:00"
    assert timed["gio_ket_thuc"].isoformat() == "2026-12-25T10:30:00+07:00"
    assert timed["ngay_bat_dau"] is None

    # Ngày đảo ngược / thiếu tzinfo / thiếu start đều trả None.
    assert sync_task._parse_google_event(
        {"start": {"date": "2026-12-26"}, "end": {"date": "2026-12-26"}}, "Asia/Ho_Chi_Minh"
    ) is None
    assert sync_task._parse_google_event(
        {"start": {"dateTime": "2026-12-25T09:00:00"}, "end": {"dateTime": "2026-12-25T10:00:00"}},
        "Asia/Ho_Chi_Minh",
    ) is None
    assert sync_task._parse_google_event({"summary": "Missing"}, "Asia/Ho_Chi_Minh") is None


def test_personal_calendar_unlinked_raises_chua_lien_ket_google():
    db = MagicMock()
    db.get.return_value = SimpleNamespace(
        ma_nd=1, ma_tk_google=None, ma_lich_google=None, refresh_token=None
    )
    with pytest.raises(AppError) as err:
        google_oauth.personal_calendar(db, 1)
    assert err.value.status == 409
    assert err.value.code == "CHUA_LIEN_KET_GOOGLE"


def test_personal_calendar_disabled_raises_loi_google(monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_SYNC_ENABLED", False)
    db = MagicMock()
    db.get.return_value = SimpleNamespace(
        ma_nd=1, ma_tk_google="sub", ma_lich_google="cal-1", refresh_token="enc"
    )
    with pytest.raises(AppError) as err:
        google_oauth.personal_calendar(db, 1)
    assert err.value.status == 502
    assert err.value.code == "LOI_GOOGLE"


def test_pull_fallback_on_410_and_conflict_detection(monkeypatch):
    db = MagicMock()
    local_conflict = SimpleNamespace(
        ma_su_kien=10,
        ma_nguoi_tao=1,
        ma_nhom=None,
        tieu_de="Local sửa",
        mo_ta=None,
        gio_bat_dau=None,
        gio_ket_thuc=None,
        ngay_bat_dau=date(2026, 12, 25),
        ngay_ket_thuc=date(2026, 12, 25),
        mui_gio="Asia/Ho_Chi_Minh",
        che_do_xem=CheDoXem.RiengTu,
        ma_lich_google="cal-1",
        ma_su_kien_google="g-10",
        etag='"old"',
        ngay_sua_google=datetime(2026, 12, 24, tzinfo=timezone.utc),
        ngay_xoa=None,
        trang_thai_dong_bo=TrangThaiDongBo.ChoDongBo,
    )
    adapter = MagicMock()
    adapter.list_events.side_effect = [
        SyncTokenExpiredError(),
        (
            [
                {
                    "id": "g-10",
                    "etag": '"new"',
                    "summary": "Remote sửa",
                    "start": {"date": "2026-12-25"},
                    "end": {"date": "2026-12-26"},
                }
            ],
            "tok-fresh",
        ),
    ]

    monkeypatch.setattr(sync_task.sync_log_entity, "get_latest_sync_token", lambda *a: "tok-expired")
    monkeypatch.setattr(sync_task.sync_log_entity, "add_log", lambda _db, log: log)
    monkeypatch.setattr(sync_task.event_entity, "find_event_by_google_id", lambda *a: local_conflict)
    monkeypatch.setattr(sync_task.event_entity, "list_events_for_sync_push", lambda *a, **kw: [])
    monkeypatch.setattr(sync_task.google_oauth, "personal_calendar", lambda *a: ("cal-1", adapter))

    result = sync_task.sync_google(db, 1, SyncRequest(huong_dong_bo="HaiChieu"))
    assert result.trang_thai == "HoanTat"
    assert result.so_cho_doi_soat == 1
    assert result.so_su_kien_keo_ve == 0
    assert local_conflict.trang_thai_dong_bo == TrangThaiDongBo.ChoDoiSoat
    assert local_conflict.tieu_de == "Local sửa"
    assert adapter.list_events.call_args_list[1].kwargs["sync_token"] is None
