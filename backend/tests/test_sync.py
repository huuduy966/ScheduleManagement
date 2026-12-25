"""Kiểm thử tích hợp API-16 (POST /api/sync/google) trên PostgreSQL (_acceptance)."""
from datetime import date, datetime, timezone
from uuid import uuid4

from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from pydantic import SecretStr
import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import engine, get_db
from app.main import create_app
from app.models.enums import TrangThaiDongBo
from app.models.event import ScheduleEvent
from app.models.group import Group
from app.models.sync_log import GoogleSyncLog
from app.models.user import User
from app.services.task import google_oauth
from app.services.utility.errors import AppError
from app.services.utility.google_calendar_adapter import (
    BatchItemResult,
    SyncTokenExpiredError,
)


class FakeAdapter:
    def __init__(self):
        self.created_calendars = []
        self.acl_rules = []
        self.granted_acl = []
        self.revoked_acl = []
        self.list_calls = []
        self.list_responses = []
        self.deleted_events = []
        self.delete_errors = set()
        self.batch_calls = []
        self.batch_handler = None

    def create_shared_calendar(self, summary, description=None, timezone=None):
        self.created_calendars.append({"summary": summary, "description": description, "timezone": timezone})
        return {"id": f"group-cal-{len(self.created_calendars)}"}

    def list_acl_rules(self, calendar_id):
        return list(self.acl_rules)

    def grant_acl(self, calendar_id, role, scope_type="user", scope_value=None, send_notifications=False):
        rule = {"id": f"user:{scope_value}", "role": role, "scope": {"type": scope_type, "value": scope_value}}
        self.granted_acl.append(rule)
        self.acl_rules.append(rule)
        return rule

    def revoke_acl(self, calendar_id, rule_id):
        self.revoked_acl.append(rule_id)
        self.acl_rules = [r for r in self.acl_rules if r.get("id") != rule_id]

    def list_events(self, calendar_id, *, time_min=None, time_max=None, sync_token=None, single_events=False, show_deleted=False, max_results=250):
        self.list_calls.append(
            {
                "calendar_id": calendar_id,
                "sync_token": sync_token,
                "single_events": single_events,
                "show_deleted": show_deleted,
            }
        )
        if not self.list_responses:
            return [], "tok-default"
        nxt = self.list_responses.pop(0)
        if isinstance(nxt, Exception):
            raise nxt
        return nxt

    def delete_event(self, calendar_id, event_id, send_updates="none"):
        if event_id in self.delete_errors:
            raise AppError("LOI_GOOGLE")
        self.deleted_events.append((calendar_id, event_id))

    def batch_upsert_events(self, calendar_id, operations, chunk_size=25):
        self.batch_calls.append((calendar_id, operations))
        if self.batch_handler is not None:
            return self.batch_handler(calendar_id, operations)
        results = []
        for req_id, google_event_id, _payload in operations:
            gid = google_event_id or f"g-created-{req_id}"
            results.append(
                BatchItemResult(
                    request_id=req_id,
                    success=True,
                    response={
                        "id": gid,
                        "etag": f'"etag-{gid}"',
                        "updated": "2026-12-25T12:00:00Z",
                    },
                    status_code=200,
                )
            )
        return results


@pytest.fixture
def env(trial_jwt):
    assert engine.url.database.endswith("_acceptance")
    api = create_app()
    with engine.connect() as connection:
        tx = connection.begin()
        try:
            with Session(connection, join_transaction_mode="create_savepoint") as db:
                api.dependency_overrides[get_db] = lambda: db
                with TestClient(api) as test_client:
                    yield test_client, db
        finally:
            tx.rollback()


def register_user(client: TestClient, db: Session, name: str, *, link_google: bool = False, google_email: str | None = None):
    email = f"{uuid4().hex}@test.example"
    reg = client.post(
        "/api/auth/register",
        json={"email": email, "hoTen": name, "matKhau": "password-123"},
    )
    assert reg.status_code == 201, reg.text
    uid = reg.json()["maND"]
    login = client.post("/api/auth/login", json={"email": email, "matKhau": "password-123"})
    headers = {"Authorization": "Bearer " + login.json()["accessToken"]}
    cal_id = f"primary-{uid}@google.example"
    if link_google or google_email:
        user = db.get(User, uid)
        user.ma_tk_google = f"sub-{uid}"
        user.email_google = google_email or f"g{uid}@gmail.com"
        user.ma_lich_google = cal_id
        user.refresh_token = "secret-refresh-token-marker"
        db.flush()
    return {"id": uid, "email": email, "google_email": google_email or f"g{uid}@gmail.com", "cal_id": cal_id, "headers": headers}


def test_sync_auth_validation_permissions_and_unlinked(env):
    client, db = env
    leader = register_user(client, db, "Leader", link_google=True)
    member = register_user(client, db, "Member", link_google=True)
    outsider = register_user(client, db, "Outsider", link_google=True)
    unlinked = register_user(client, db, "Unlinked", link_google=False)

    # 401 khi không có token
    assert client.post("/api/sync/google", json={}).status_code == 401

    # 400 khi sai huongDongBo hoặc maNhom <= 0
    bad_dir = client.post("/api/sync/google", headers=leader["headers"], json={"huongDongBo": "Sai"})
    assert bad_dir.status_code == 400 and bad_dir.json()["maLoi"] == "DU_LIEU_KHONG_HOP_LE"
    bad_gid = client.post("/api/sync/google", headers=leader["headers"], json={"maNhom": 0})
    assert bad_gid.status_code == 400 and bad_gid.json()["maLoi"] == "DU_LIEU_KHONG_HOP_LE"

    # 409 khi chưa liên kết Google
    r_unlinked = client.post("/api/sync/google", headers=unlinked["headers"], json={})
    assert r_unlinked.status_code == 409 and r_unlinked.json()["maLoi"] == "CHUA_LIEN_KET_GOOGLE"

    # 404 khi nhóm không tồn tại
    assert client.post("/api/sync/google", headers=leader["headers"], json={"maNhom": 99999999}).status_code == 404

    # 403 khi thành viên thường hoặc người ngoài đồng bộ lịch nhóm
    gid = client.post("/api/groups", headers=leader["headers"], json={"tenNhom": "Nhóm Sync"}).json()["maNhom"]
    client.post(f"/api/groups/{gid}/members", headers=leader["headers"], json={"maND": member["id"]})
    for user in (member, outsider):
        denied = client.post("/api/sync/google", headers=user["headers"], json={"maNhom": gid})
        assert denied.status_code == 403 and denied.json()["maLoi"] == "KHONG_PHAI_TRUONG_NHOM"


def test_sync_disabled_and_google_failure_preserve_local_events_without_leaks(env, monkeypatch, caplog):
    client, db = env
    key = Fernet.generate_key()
    secret_refresh = "super-secret-oauth-refresh-token"
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "client-id")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", SecretStr("client-secret"))
    monkeypatch.setattr(settings, "GOOGLE_REDIRECT_URI", "http://127.0.0.1:8001/api/auth/google/callback")
    monkeypatch.setattr(settings, "GOOGLE_TOKEN_ENCRYPTION_KEY", SecretStr(key.decode()))
    monkeypatch.setattr(settings, "GOOGLE_SYNC_ENABLED", False)
    monkeypatch.setattr(settings, "GOOGLE_SERVICE_ACCOUNT_FILE", "unused-sa.json")

    user = register_user(client, db, "User")
    u_row = db.get(User, user["id"])
    u_row.ma_tk_google = "sub-disabled"
    u_row.email_google = "u@gmail.com"
    u_row.ma_lich_google = "cal-disabled"
    u_row.refresh_token = Fernet(key).encrypt(secret_refresh.encode()).decode()
    db.flush()

    ev = client.post(
        "/api/events",
        headers=user["headers"],
        json={"tieuDe": "Giữ nguyên", "ngayBatDau": "2026-12-25", "ngayKetThuc": "2026-12-25"},
    ).json()

    # Tắt đồng bộ -> 502 LOI_GOOGLE, không fallback Service Account
    r_disabled = client.post("/api/sync/google", headers=user["headers"], json={})
    assert r_disabled.status_code == 502 and r_disabled.json()["maLoi"] == "LOI_GOOGLE"
    assert secret_refresh not in caplog.text and secret_refresh not in r_disabled.text

    # Bật sync nhưng list_events lỗi -> 502 LOI_GOOGLE, ghi log ThatBai, sự kiện vẫn còn nguyên
    fake = FakeAdapter()
    fake.list_responses = [AppError("LOI_GOOGLE")]
    monkeypatch.setattr(google_oauth, "personal_calendar", lambda _db, _uid: ("cal-disabled", fake))

    r_fail = client.post("/api/sync/google", headers=user["headers"], json={"huongDongBo": "HaiChieu"})
    assert r_fail.status_code == 502 and r_fail.json()["maLoi"] == "LOI_GOOGLE"
    assert client.get(f"/api/events/{ev['maSuKien']}", headers=user["headers"]).status_code == 200
    logs = db.scalars(select(GoogleSyncLog).where(GoogleSyncLog.ma_nd == user["id"])).all()
    assert len(logs) == 1 and logs[0].trang_thai == "ThatBai" and logs[0].ma_loi == "LOI_GOOGLE"
    assert secret_refresh not in (logs[0].noi_dung_loi or "")
    assert fake.batch_calls == []


def test_personal_push_create_update_delete_and_partial_batch_error(env, monkeypatch):
    client, db = env
    user = register_user(client, db, "Owner", link_google=True)
    fake = FakeAdapter()
    monkeypatch.setattr(google_oauth, "personal_calendar", lambda _db, _uid: (user["cal_id"], fake))

    # 1. Tạo sự kiện cả ngày và có giờ
    e_all_day = client.post(
        "/api/events",
        headers=user["headers"],
        json={"tieuDe": "Cả ngày", "ngayBatDau": "2026-12-25", "ngayKetThuc": "2026-12-25"},
    ).json()
    e_timed = client.post(
        "/api/events",
        headers=user["headers"],
        json={
            "tieuDe": "Có giờ",
            "gioBatDau": "2026-12-25T09:00:00+07:00",
            "gioKetThuc": "2026-12-25T10:00:00+07:00",
        },
    ).json()
    # 2. Sự kiện xóa mềm cục bộ khi chưa từng đẩy lên Google
    e_del_local = client.post(
        "/api/events",
        headers=user["headers"],
        json={"tieuDe": "Xóa sớm", "ngayBatDau": "2026-12-26", "ngayKetThuc": "2026-12-26"},
    ).json()
    assert client.delete(f"/api/events/{e_del_local['maSuKien']}", headers=user["headers"]).status_code == 204

    r1 = client.post("/api/sync/google", headers=user["headers"], json={"huongDongBo": "DayLen"})
    assert r1.status_code == 200, r1.text
    body1 = r1.json()
    assert body1["trangThai"] == "HoanTat"
    assert body1["soSuKienDayLen"] == 2
    assert body1["soLoi"] == 0
    assert fake.deleted_events == []

    # Kiểm tra end.date gửi sang Google đã cộng +1 ngày (qua batch payload)
    _, ops = fake.batch_calls[0]
    all_day_op = next(p for rid, _, p in ops if int(rid) == e_all_day["maSuKien"])
    assert all_day_op.ngay_bat_dau == date(2026, 12, 25)
    assert all_day_op.ngay_ket_thuc == date(2026, 12, 25)

    # Kiểm tra trạng thái DB sau đẩy
    ev1_row = db.get(ScheduleEvent, e_all_day["maSuKien"])
    ev2_row = db.get(ScheduleEvent, e_timed["maSuKien"])
    ev_del_local_row = db.get(ScheduleEvent, e_del_local["maSuKien"])
    assert ev1_row.trang_thai_dong_bo == TrangThaiDongBo.DaDongBo
    assert ev1_row.ma_su_kien_google == f"g-created-{e_all_day['maSuKien']}"
    assert ev_del_local_row.trang_thai_dong_bo == TrangThaiDongBo.DaDongBo

    # 3. Xóa mềm e_all_day (đã đồng bộ), sửa e_timed và thêm e_fail để thử lỗi từng phần (503)
    assert client.delete(f"/api/events/{e_all_day['maSuKien']}", headers=user["headers"]).status_code == 204
    client.put(
        f"/api/events/{e_timed['maSuKien']}",
        headers=user["headers"],
        json={
            "tieuDe": "Có giờ mới",
            "gioBatDau": "2026-12-25T09:00:00+07:00",
            "gioKetThuc": "2026-12-25T11:00:00+07:00",
        },
    )
    e_fail = client.post(
        "/api/events",
        headers=user["headers"],
        json={"tieuDe": "Sẽ lỗi 503", "ngayBatDau": "2026-12-27", "ngayKetThuc": "2026-12-27"},
    ).json()

    def mixed_batch(_cal_id, operations):
        out = []
        for req_id, gid, _p in operations:
            if int(req_id) == e_fail["maSuKien"]:
                out.append(BatchItemResult(request_id=req_id, success=False, status_code=503, error_type="HttpError"))
            else:
                out.append(
                    BatchItemResult(
                        request_id=req_id,
                        success=True,
                        response={"id": gid, "etag": '"etag-v2"', "updated": "2026-12-25T13:00:00Z"},
                        status_code=200,
                    )
                )
        return out

    fake.batch_handler = mixed_batch
    r2 = client.post("/api/sync/google", headers=user["headers"], json={"huongDongBo": "DayLen"})
    assert r2.status_code == 200
    body2 = r2.json()
    assert body2["trangThai"] == "ChuaHoanTat"
    assert body2["soSuKienDayLen"] == 2  # 1 delete + 1 update
    assert body2["soLoi"] == 1
    assert fake.deleted_events == [(user["cal_id"], ev1_row.ma_su_kien_google)]
    assert db.get(ScheduleEvent, e_fail["maSuKien"]).trang_thai_dong_bo == TrangThaiDongBo.LoiDongBo
    fail_log = db.scalar(
        select(GoogleSyncLog).where(
            GoogleSyncLog.ma_su_kien == e_fail["maSuKien"],
            GoogleSyncLog.trang_thai == "ThatBai",
        )
    )
    assert fail_log is not None and fail_log.gio_thu_lai is not None and fail_log.ma_loi == "HTTP_503"


def test_personal_pull_incremental_410_fallback_and_conflicts(env, monkeypatch):
    client, db = env
    user = register_user(client, db, "PullUser", link_google=True)
    fake = FakeAdapter()
    monkeypatch.setattr(google_oauth, "personal_calendar", lambda _db, _uid: (user["cal_id"], fake))

    # Lần 1: kéo 1 cả ngày (31/12 -> 02/01 => lưu 31/12 -> 01/01) và 1 có giờ
    fake.list_responses = [
        (
            [
                {
                    "id": "g-allday",
                    "etag": '"a1"',
                    "summary": "Nghỉ Tết",
                    "start": {"date": "2026-12-31"},
                    "end": {"date": "2027-01-02"},
                },
                {
                    "id": "g-timed",
                    "etag": '"t1"',
                    "summary": "Họp Google",
                    "start": {"dateTime": "2026-12-25T09:00:00+07:00", "timeZone": "Asia/Ho_Chi_Minh"},
                    "end": {"dateTime": "2026-12-25T10:00:00+07:00", "timeZone": "Asia/Ho_Chi_Minh"},
                },
            ],
            "tok-1",
        )
    ]
    r1 = client.post("/api/sync/google", headers=user["headers"], json={"huongDongBo": "KeoVe"})
    assert r1.status_code == 200
    assert r1.json()["soSuKienKeoVe"] == 2
    assert fake.list_calls[0]["sync_token"] is None
    assert fake.list_calls[0]["single_events"] is False

    ev_allday = db.scalar(select(ScheduleEvent).where(ScheduleEvent.ma_su_kien_google == "g-allday"))
    ev_timed = db.scalar(select(ScheduleEvent).where(ScheduleEvent.ma_su_kien_google == "g-timed"))
    assert ev_allday.ngay_bat_dau == date(2026, 12, 31)
    assert ev_allday.ngay_ket_thuc == date(2027, 1, 1)

    # Gắn note vào g-timed để kiểm tra bị xóa khi cancelled từ Google
    note = client.post(
        "/api/notes",
        headers=user["headers"],
        json={"maSuKien": ev_timed.ma_su_kien, "noiDung": "Note theo lịch Google"},
    ).json()

    # Sửa g-allday cục bộ để tạo xung đột 2 chiều ở lần 2
    client.put(
        f"/api/events/{ev_allday.ma_su_kien}",
        headers=user["headers"],
        json={"tieuDe": "Nghỉ Tết (local)", "ngayBatDau": "2026-12-31", "ngayKetThuc": "2027-01-01"},
    )

    # Lần 2 (HaiChieu): dùng tok-1, g-timed bị cancelled, g-allday sửa etag mới -> xung đột ChoDoiSoat
    fake.list_responses = [
        (
            [
                {"id": "g-timed", "status": "cancelled", "etag": '"t2"'},
                {
                    "id": "g-allday",
                    "etag": '"a2"',
                    "summary": "Nghỉ Tết (remote)",
                    "start": {"date": "2026-12-31"},
                    "end": {"date": "2027-01-02"},
                },
            ],
            "tok-2",
        )
    ]
    r2 = client.post("/api/sync/google", headers=user["headers"], json={"huongDongBo": "HaiChieu"})
    assert r2.status_code == 200
    body2 = r2.json()
    assert fake.list_calls[1]["sync_token"] == "tok-1"
    assert fake.list_calls[1]["single_events"] is False
    assert body2["soSuKienKeoVe"] == 1
    assert body2["soChoDoiSoat"] == 1
    assert body2["soSuKienDayLen"] == 0  # ChoDoiSoat không bị đẩy đè!
    assert fake.batch_calls == []
    assert client.get(f"/api/events/{ev_timed.ma_su_kien}", headers=user["headers"]).status_code == 404
    assert client.put(f"/api/notes/{note['maGhiChu']}", headers=user["headers"], json={"noiDung": "x"}).status_code == 404
    db.refresh(ev_allday)
    assert ev_allday.trang_thai_dong_bo == TrangThaiDongBo.ChoDoiSoat
    assert ev_allday.tieu_de == "Nghỉ Tết (local)"

    # Lần 3: giả lập 410 SyncTokenExpiredError -> tự fallback full sync và lưu tok-3
    fake.list_responses = [SyncTokenExpiredError(), ([], "tok-3")]
    r3 = client.post("/api/sync/google", headers=user["headers"], json={"huongDongBo": "KeoVe"})
    assert r3.status_code == 200
    assert fake.list_calls[2]["sync_token"] == "tok-2"
    assert fake.list_calls[3]["sync_token"] is None
    assert fake.list_calls[3]["show_deleted"] is False
    # Lần 4 dùng tok-3
    fake.list_responses = [([], "tok-4")]
    client.post("/api/sync/google", headers=user["headers"], json={"huongDongBo": "KeoVe"})
    assert fake.list_calls[4]["sync_token"] == "tok-3"

    # Kiểm tra thêm xung đột S2.8: cục bộ đang ChoDongBo nhưng Google báo cancelled
    ev_cancel_conflict = client.post(
        "/api/events",
        headers=user["headers"],
        json={"tieuDe": "Giữ lại khi Google xóa", "ngayBatDau": "2026-12-28", "ngayKetThuc": "2026-12-28"},
    ).json()
    ev_cc_row = db.get(ScheduleEvent, ev_cancel_conflict["maSuKien"])
    ev_cc_row.ma_lich_google = user["cal_id"]
    ev_cc_row.ma_su_kien_google = "g-cancel-conflict"
    ev_cc_row.etag = '"c1"'
    ev_cc_row.trang_thai_dong_bo = TrangThaiDongBo.ChoDongBo
    db.flush()
    fake.list_responses = [([{"id": "g-cancel-conflict", "status": "cancelled", "etag": '"c2"'}], "tok-5")]
    r_cc = client.post("/api/sync/google", headers=user["headers"], json={"huongDongBo": "KeoVe"})
    assert r_cc.status_code == 200 and r_cc.json()["soChoDoiSoat"] == 1
    db.refresh(ev_cc_row)
    assert ev_cc_row.ngay_xoa is None and ev_cc_row.trang_thai_dong_bo == TrangThaiDongBo.ChoDoiSoat


def test_group_sync_creates_calendar_manages_acl_and_private_viewers(env, monkeypatch):
    client, db = env
    leader = register_user(client, db, "Leader", link_google=True, google_email="leader@gmail.com")
    m_sel = register_user(client, db, "Selected", link_google=True, google_email="selected@gmail.com")
    m_other = register_user(client, db, "Other", link_google=True, google_email="other@gmail.com")

    fake = FakeAdapter()
    monkeypatch.setattr(google_oauth, "personal_calendar", lambda _db, _uid: (leader["cal_id"], fake))

    gid = client.post(
        "/api/groups",
        headers=leader["headers"],
        json={"tenNhom": "Nhóm SOA", "moLichChung": True},
    ).json()["maNhom"]
    client.post(f"/api/groups/{gid}/members", headers=leader["headers"], json={"maND": m_sel["id"]})
    client.post(f"/api/groups/{gid}/members", headers=leader["headers"], json={"maND": m_other["id"]})

    # Tạo 1 sự kiện CongKhai + 1 sự kiện GioiHan chọn m_sel
    ev_pub = client.post(
        "/api/events",
        headers=leader["headers"],
        json={
            "maNhom": gid,
            "tieuDe": "Họp chung",
            "ngayBatDau": "2026-12-25",
            "ngayKetThuc": "2026-12-25",
            "cheDoXem": "CongKhai",
        },
    ).json()
    ev_lim = client.post(
        "/api/events",
        headers=leader["headers"],
        json={
            "maNhom": gid,
            "tieuDe": "Họp kín",
            "ngayBatDau": "2026-12-26",
            "ngayKetThuc": "2026-12-26",
            "cheDoXem": "GioiHan",
            "danhSachNguoiXem": [m_sel["id"]],
        },
    ).json()

    # Lần 1: moLichChung=True -> tạo lịch Google nhóm, cấp reader ACL, đẩy sự kiện GioiHan dạng private
    r1 = client.post("/api/sync/google", headers=leader["headers"], json={"maNhom": gid, "huongDongBo": "HaiChieu"})
    assert r1.status_code == 200, r1.text
    assert r1.json()["trangThai"] == "HoanTat"
    assert r1.json()["soSuKienDayLen"] == 2
    assert len(fake.created_calendars) == 1
    assert db.get(Group, gid).ma_lich_google == "group-cal-1"
    assert {r["scope"]["value"] for r in fake.granted_acl} == {"selected@gmail.com", "other@gmail.com"}

    _, ops = fake.batch_calls[0]
    lim_payload = next(p for rid, _, p in ops if int(rid) == ev_lim["maSuKien"])
    pub_payload = next(p for rid, _, p in ops if int(rid) == ev_pub["maSuKien"])
    assert lim_payload.visibility == "private"
    assert lim_payload.email_nguoi_xem == ["selected@gmail.com"]
    assert pub_payload.visibility == "default"

    # Lần 2: tắt moLichChung=False -> thu hồi ACL thành viên thường, giữ nguyên owner
    fake.acl_rules.append({"id": "user:leader@gmail.com", "role": "owner", "scope": {"type": "user", "value": "leader@gmail.com"}})
    assert client.patch(f"/api/groups/{gid}/sharing", headers=leader["headers"], json={"moLichChung": False}).status_code == 200
    r2 = client.post("/api/sync/google", headers=leader["headers"], json={"maNhom": gid, "huongDongBo": "DayLen"})
    assert r2.status_code == 200
    assert set(fake.revoked_acl) == {"user:selected@gmail.com", "user:other@gmail.com"}
    assert any(r["id"] == "user:leader@gmail.com" for r in fake.acl_rules)
    assert len(fake.created_calendars) == 1  # Không tạo lịch trùng
