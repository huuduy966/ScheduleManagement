"""Kiểm thử service và hợp đồng HTTP không cần PostgreSQL."""
from datetime import date, datetime, timezone
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient
from app.core.database import get_db
from app.core.dependencies import CurrentUser, get_current_user
from app.main import create_app
from app.models.enums import CheDoXem, TrangThaiDongBo
from app.schemas.event import UpdateEventRequest
from app.services.task import personal
from app.services.utility.errors import AppError


def sample_event():
    now = datetime.now(timezone.utc)
    return SimpleNamespace(ma_su_kien=7, ma_nguoi_tao=1, ma_nhom=None, ngay_xoa=None,
        tieu_de='Cũ', mo_ta=None, gio_bat_dau=None, gio_ket_thuc=None,
        ngay_bat_dau=date(2026, 12, 23), ngay_ket_thuc=date(2026, 12, 23),
        mui_gio='Asia/Ho_Chi_Minh', che_do_xem=CheDoXem.RiengTu,
        trang_thai_dong_bo=TrangThaiDongBo.NoiBo, ngay_tao=now, ngay_sua=now)


def test_update_preserves_unmodified_fields(monkeypatch):
    event, db = sample_event(), Mock()
    monkeypatch.setattr(personal.entity, 'get_event', lambda db, event_id: event)
    monkeypatch.setattr(personal.entity, 'get_user', lambda db, user_id: SimpleNamespace(ma_tk_google=None))
    event.mui_gio = 'America/New_York'
    event.mo_ta = 'Giữ nguyên'
    request = UpdateEventRequest(tieu_de='Mới', ngay_bat_dau=event.ngay_bat_dau,
                                 ngay_ket_thuc=event.ngay_ket_thuc)
    assert 'mui_gio' not in request.model_fields_set
    result = personal.update_event(db, 1, 7, request)
    assert result.mui_gio == 'America/New_York' and result.mo_ta == 'Giữ nguyên'
    assert result.tieu_de == 'Mới' and result.ngay_bat_dau == date(2026, 12, 23)
    db.commit.assert_called_once()


def test_ownership_and_time_errors_rollback(monkeypatch):
    event, db = sample_event(), Mock()
    monkeypatch.setattr(personal.entity, 'get_event', lambda db, event_id: event)
    with pytest.raises(AppError) as denied:
        personal.event_for_user(db, 2, 7)
    assert denied.value.status == 403
    event.ma_nhom = 9
    with pytest.raises(AppError) as group_denied:
        personal.event_for_user(db, 1, 7)
    assert group_denied.value.status == 403
    event.ma_nhom = None
    request = UpdateEventRequest(tieu_de='Sai', ngay_bat_dau='2026-12-24', ngay_ket_thuc='2026-12-23')
    with pytest.raises(AppError) as invalid:
        personal.update_event(db, 1, 7, request)
    assert invalid.value.status == 422
    db.rollback.assert_called_once()
    db.commit.assert_not_called()


def test_openapi_and_group_dispatch_without_database(monkeypatch):
    from app.api.v1 import personal as personal_router

    captured = {}

    def fake_list_group_events(db, user_id, group_id, start, end):
        captured["args"] = (user_id, group_id, start, end)
        return []

    monkeypatch.setattr(personal_router.group_schedule, "list_group_events", fake_list_group_events)

    app = create_app()
    app.dependency_overrides[get_db] = lambda: object()
    app.dependency_overrides[get_current_user] = lambda: CurrentUser(user_id=1)
    with TestClient(app) as client:
        assert client.get('/docs').status_code == 200
        spec = client.get('/openapi.json').json()
        assert '/api/auth/register' in spec['paths']
        assert '/api/auth/google/link' in spec['paths']
        assert '/api/auth/refresh' in spec['paths']
        assert '/api/groups' in spec['paths']
        assert '/api/events/{maSuKien}/viewers' in spec['paths']
        assert '/api/v1/users' not in spec['paths']
        assert 'maLoi' in spec['components']['schemas']['ProblemDetails']['required']
        assert 'tieuDe' in spec['components']['schemas']['CreateEventRequest']['properties']
        response = client.get('/api/events', params={'from': '2026-12-23T00:00:00Z', 'to': '2026-12-24T00:00:00Z', 'maNhom': 9})
        assert response.status_code == 200 and response.json() == []
        assert captured["args"][:2] == (1, 9)
