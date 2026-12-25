"""Kiểm thử đơn vị tầng Task của mục 4.5 (không cần PostgreSQL)."""
from datetime import date, datetime, timezone
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from app.models.enums import CheDoXem, TrangThaiDongBo
from app.schemas.event import CreateEventRequest, SetEventViewersRequest
from app.schemas.group import CreateGroupRequest
from app.services.task import group_schedule, groups
from app.services.utility.errors import AppError


def _now():
    return datetime(2026, 12, 25, 9, 0, tzinfo=timezone.utc)


def _sample_group(group_id=10, leader_id=1, open_calendar=False):
    now = _now()
    return SimpleNamespace(
        ma_nhom=group_id,
        ma_truong_nhom=leader_id,
        ten_nhom="Nhóm SOA",
        mo_lich_chung=open_calendar,
        ma_lich_google=None,
        ngay_tao=now,
        ngay_sua=now,
    )


def _sample_event(event_id=7, group_id=10, leader_id=1, mode=CheDoXem.GioiHan):
    now = _now()
    return SimpleNamespace(
        ma_su_kien=event_id,
        ma_nguoi_tao=leader_id,
        ma_nhom=group_id,
        tieu_de="Họp nhóm",
        mo_ta=None,
        gio_bat_dau=None,
        gio_ket_thuc=None,
        ngay_bat_dau=date(2026, 12, 25),
        ngay_ket_thuc=date(2026, 12, 25),
        mui_gio="Asia/Ho_Chi_Minh",
        che_do_xem=mode,
        trang_thai_dong_bo=TrangThaiDongBo.NoiBo,
        ngay_tao=now,
        ngay_sua=now,
        ngay_xoa=None,
    )


def test_create_group_rolls_back_when_add_member_fails(monkeypatch):
    db = Mock()

    def fake_add_group(_db, group):
        group.ma_nhom = 10
        group.ngay_tao = _now()
        group.ngay_sua = _now()
        return group

    def fail_add_member(_db, _member):
        raise RuntimeError("DB failure on add_member")

    monkeypatch.setattr(groups.group_entity, "add_group", fake_add_group)
    monkeypatch.setattr(groups.member_entity, "add_member", fail_add_member)

    with pytest.raises(RuntimeError, match="DB failure"):
        groups.create_group(db, 1, CreateGroupRequest(ten_nhom="Nhóm lỗi"))

    db.commit.assert_not_called()
    db.rollback.assert_called_once()


def test_create_group_calls_rollback_once_when_commit_fails(monkeypatch):
    db = Mock()
    db.commit.side_effect = RuntimeError("Commit failed")

    def fake_add_group(_db, group):
        group.ma_nhom = 10
        group.ngay_tao = _now()
        group.ngay_sua = _now()
        return group

    monkeypatch.setattr(groups.group_entity, "add_group", fake_add_group)
    monkeypatch.setattr(groups.member_entity, "add_member", lambda _db, m: m)

    with pytest.raises(RuntimeError, match="Commit failed"):
        groups.create_group(db, 1, CreateGroupRequest(ten_nhom="Nhóm lỗi commit"))

    db.commit.assert_called_once()
    db.rollback.assert_called_once()


def test_leader_required_and_cannot_remove_leader(monkeypatch):
    db = Mock()
    group = _sample_group(group_id=10, leader_id=1)
    monkeypatch.setattr(groups.group_entity, "get_group", lambda _db, _gid: group)

    with pytest.raises(AppError) as err_not_leader:
        groups.require_leader(db, 2, 10)
    assert err_not_leader.value.status == 403
    assert err_not_leader.value.code == "KHONG_PHAI_TRUONG_NHOM"

    with pytest.raises(AppError) as err_remove_leader:
        groups.remove_member(db, 1, 10, 1)
    assert err_remove_leader.value.status == 409
    assert err_remove_leader.value.code == "KHONG_THE_XOA_TRUONG_NHOM"
    db.commit.assert_not_called()


def test_missing_group_returns_404(monkeypatch):
    db = Mock()
    monkeypatch.setattr(groups.group_entity, "get_group", lambda _db, _gid: None)

    with pytest.raises(AppError) as err:
        groups.require_group(db, 999)
    assert err.value.status == 404


def test_create_group_event_rejects_viewer_outside_group(monkeypatch):
    db = Mock()
    group = _sample_group(group_id=10, leader_id=1)
    monkeypatch.setattr(groups.group_entity, "get_group", lambda _db, _gid: group)
    monkeypatch.setattr(group_schedule.member_entity, "list_member_ids", lambda _db, _gid: {1, 2})

    req = CreateEventRequest(
        ma_nhom=10,
        tieu_de="Họp kín",
        ngay_bat_dau=date(2026, 12, 25),
        ngay_ket_thuc=date(2026, 12, 25),
        che_do_xem=CheDoXem.GioiHan,
        danh_sach_nguoi_xem=[2, 99],
    )
    with pytest.raises(AppError) as err:
        group_schedule.create_group_event(db, 1, req)
    assert err.value.status == 422
    assert err.value.code == "NGUOI_XEM_KHONG_THUOC_NHOM"
    db.commit.assert_not_called()


def test_set_event_viewers_rejects_personal_event(monkeypatch):
    db = Mock()
    personal_event = _sample_event(event_id=7, group_id=None, leader_id=1, mode=CheDoXem.RiengTu)
    monkeypatch.setattr(group_schedule.event_entity, "get_event", lambda _db, _eid: personal_event)

    req = SetEventViewersRequest(che_do_xem=CheDoXem.CongKhai)
    with pytest.raises(AppError) as err:
        group_schedule.set_event_viewers(db, 1, 7, req)
    assert err.value.status == 422
    assert err.value.code == "KHONG_PHAI_SU_KIEN_NHOM"
    db.commit.assert_not_called()


def test_list_group_events_selective_acl_independent_of_sharing(monkeypatch):
    db = Mock()
    group = _sample_group(group_id=10, leader_id=1, open_calendar=False)
    ev_public = _sample_event(event_id=1, group_id=10, mode=CheDoXem.CongKhai)
    ev_selected = _sample_event(event_id=2, group_id=10, mode=CheDoXem.GioiHan)
    ev_other = _sample_event(event_id=3, group_id=10, mode=CheDoXem.GioiHan)

    monkeypatch.setattr(groups.group_entity, "get_group", lambda _db, _gid: group)
    monkeypatch.setattr(group_schedule.member_entity, "is_member", lambda _db, _gid, uid: uid in {1, 2, 3})
    monkeypatch.setattr(
        group_schedule.event_entity,
        "list_group_events",
        lambda _db, _gid, _s, _e: [ev_public, ev_selected, ev_other],
    )
    monkeypatch.setattr(
        group_schedule.viewer_entity,
        "list_allowed_event_ids",
        lambda _db, _gid, uid: {2} if uid == 2 else set(),
    )
    monkeypatch.setattr(
        group_schedule.viewer_entity,
        "list_viewer_ids_by_event_ids",
        lambda _db, _ids: {2: [2], 3: [3]},
    )

    start = datetime(2026, 12, 24, 0, 0, tzinfo=timezone.utc)
    end = datetime(2026, 12, 26, 0, 0, tzinfo=timezone.utc)

    leader_events = group_schedule.list_group_events(db, 1, 10, start, end)
    assert [e.ma_su_kien for e in leader_events] == [1, 2, 3]
    assert leader_events[1].danh_sach_nguoi_xem == [2]

    member_selected = group_schedule.list_group_events(db, 2, 10, start, end)
    assert [e.ma_su_kien for e in member_selected] == [2]
    assert member_selected[0].danh_sach_nguoi_xem is None

    member_unselected = group_schedule.list_group_events(db, 3, 10, start, end)
    assert member_unselected == []

    with pytest.raises(AppError) as err_outsider:
        group_schedule.list_group_events(db, 4, 10, start, end)
    assert err_outsider.value.status == 403
