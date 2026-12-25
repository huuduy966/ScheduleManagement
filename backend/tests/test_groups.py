"""Kiểm thử tích hợp mục 4.5 trên PostgreSQL (_acceptance, hoàn tác sau mỗi test)."""
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.database import engine, get_db
from app.main import create_app


@pytest.fixture
def client(trial_jwt):
    assert engine.url.database.endswith("_acceptance")
    api = create_app()
    with engine.connect() as connection:
        tx = connection.begin()
        try:
            with Session(connection, join_transaction_mode="create_savepoint") as db:
                api.dependency_overrides[get_db] = lambda: db
                with TestClient(api) as test_client:
                    yield test_client
        finally:
            tx.rollback()


def register_and_login(client: TestClient, full_name: str):
    email = f"{uuid4().hex}@test.example"
    reg = client.post(
        "/api/auth/register",
        json={"email": email, "hoTen": full_name, "matKhau": "password-123"},
    )
    assert reg.status_code == 201, reg.text
    user_id = reg.json()["maND"]
    login = client.post("/api/auth/login", json={"email": email, "matKhau": "password-123"})
    assert login.status_code == 200, login.text
    headers = {"Authorization": "Bearer " + login.json()["accessToken"]}
    return {"id": user_id, "email": email, "headers": headers}


def test_groups_crud_and_cascade_delete(client: TestClient):
    leader = register_and_login(client, "Trưởng nhóm")
    member = register_and_login(client, "Thành viên")
    outsider = register_and_login(client, "Người ngoài")

    assert client.get("/api/groups").status_code == 401

    created = client.post(
        "/api/groups",
        headers=leader["headers"],
        json={"tenNhom": "Nhóm SOA", "moLichChung": False},
    )
    assert created.status_code == 201, created.text
    group = created.json()
    gid = group["maNhom"]
    assert group["tenNhom"] == "Nhóm SOA"
    assert group["maTruongNhom"] == leader["id"]
    assert group["laTruongNhom"] is True
    assert group["moLichChung"] is False
    assert group["soThanhVien"] == 1

    # Danh sách nhóm chỉ gồm nhóm đã tham gia.
    assert [g["maNhom"] for g in client.get("/api/groups", headers=leader["headers"]).json()] == [gid]
    assert client.get("/api/groups", headers=outsider["headers"]).json() == []

    # Thêm thành viên để kiểm tra laTruongNhom=False và chặn sửa/xóa nhóm.
    added = client.post(
        f"/api/groups/{gid}/members",
        headers=leader["headers"],
        json={"email": member["email"]},
    )
    assert added.status_code == 201, added.text
    member_groups = client.get("/api/groups", headers=member["headers"]).json()
    assert len(member_groups) == 1
    assert member_groups[0]["laTruongNhom"] is False
    assert member_groups[0]["soThanhVien"] == 2

    denied_update = client.put(
        f"/api/groups/{gid}",
        headers=member["headers"],
        json={"tenNhom": "Hack", "moLichChung": True},
    )
    assert denied_update.status_code == 403
    assert denied_update.json()["maLoi"] == "KHONG_PHAI_TRUONG_NHOM"

    denied_delete = client.delete(f"/api/groups/{gid}", headers=member["headers"])
    assert denied_delete.status_code == 403
    assert denied_delete.json()["maLoi"] == "KHONG_PHAI_TRUONG_NHOM"

    updated = client.put(
        f"/api/groups/{gid}",
        headers=leader["headers"],
        json={"tenNhom": "Nhóm SOA Cập Nhật", "moLichChung": True},
    )
    assert updated.status_code == 200
    assert updated.json()["tenNhom"] == "Nhóm SOA Cập Nhật"
    assert updated.json()["moLichChung"] is True
    assert updated.json()["soThanhVien"] == 2

    # Tạo sự kiện và ghi chú nhóm để kiểm tra cascade delete.
    ev = client.post(
        "/api/events",
        headers=leader["headers"],
        json={
            "maNhom": gid,
            "tieuDe": "Họp cuối kỳ",
            "ngayBatDau": "2026-12-26",
            "ngayKetThuc": "2026-12-26",
        },
    )
    assert ev.status_code == 201
    eid = ev.json()["maSuKien"]

    note = client.post(
        "/api/notes",
        headers=leader["headers"],
        json={"maNhom": gid, "noiDung": "Ghi chú nhóm"},
    )
    assert note.status_code == 201

    assert client.delete(f"/api/groups/{gid}", headers=leader["headers"]).status_code == 204
    assert client.get("/api/groups", headers=leader["headers"]).json() == []
    assert client.get(f"/api/events/{eid}", headers=leader["headers"]).status_code == 404
    assert (
        client.put(
            f"/api/groups/{gid}",
            headers=leader["headers"],
            json={"tenNhom": "Không còn", "moLichChung": False},
        ).status_code
        == 404
    )


def test_members_management_and_constraints(client: TestClient):
    leader = register_and_login(client, "Trưởng nhóm")
    m1 = register_and_login(client, "Thành viên 1")
    m2 = register_and_login(client, "Thành viên 2")

    gid = client.post(
        "/api/groups", headers=leader["headers"], json={"tenNhom": "Nhóm TV"}
    ).json()["maNhom"]

    # Thêm bằng email và maND.
    r1 = client.post(
        f"/api/groups/{gid}/members",
        headers=leader["headers"],
        json={"email": m1["email"].upper()},
    )
    assert r1.status_code == 201
    assert r1.json()["maND"] == m1["id"]
    assert r1.json()["laTruongNhom"] is False

    r2 = client.post(
        f"/api/groups/{gid}/members",
        headers=leader["headers"],
        json={"maND": m2["id"]},
    )
    assert r2.status_code == 201
    assert r2.json()["maND"] == m2["id"]

    # Chặn thêm trùng và user không tồn tại.
    dup = client.post(
        f"/api/groups/{gid}/members",
        headers=leader["headers"],
        json={"maND": m1["id"]},
    )
    assert dup.status_code == 409
    assert dup.json()["maLoi"] == "THANH_VIEN_DA_TON_TAI"

    missing = client.post(
        f"/api/groups/{gid}/members",
        headers=leader["headers"],
        json={"maND": 99999999},
    )
    assert missing.status_code == 404

    # Thành viên thường không được xem, thêm hoặc xóa thành viên.
    assert client.get(f"/api/groups/{gid}/members", headers=m1["headers"]).status_code == 403
    assert (
        client.post(
            f"/api/groups/{gid}/members",
            headers=m1["headers"],
            json={"email": "new@test.example"},
        ).status_code
        == 403
    )
    assert (
        client.delete(f"/api/groups/{gid}/members/{m2['id']}", headers=m1["headers"]).status_code
        == 403
    )

    members = client.get(f"/api/groups/{gid}/members", headers=leader["headers"]).json()
    assert len(members) == 3
    assert {m["maND"] for m in members} == {leader["id"], m1["id"], m2["id"]}

    # Chặn xóa trưởng nhóm.
    rm_leader = client.delete(
        f"/api/groups/{gid}/members/{leader['id']}", headers=leader["headers"]
    )
    assert rm_leader.status_code == 409
    assert rm_leader.json()["maLoi"] == "KHONG_THE_XOA_TRUONG_NHOM"

    # Xóa thành viên không tồn tại -> 404.
    assert (
        client.delete(f"/api/groups/{gid}/members/99999999", headers=leader["headers"]).status_code
        == 404
    )

    # Xóa hợp lệ.
    assert (
        client.delete(f"/api/groups/{gid}/members/{m2['id']}", headers=leader["headers"]).status_code
        == 204
    )
    assert len(client.get(f"/api/groups/{gid}/members", headers=leader["headers"]).json()) == 2


def test_selective_acl_matrix_viewers_and_member_removal(client: TestClient):
    u101 = register_and_login(client, "Trưởng nhóm 101")
    u102 = register_and_login(client, "TV được chọn 102")
    u103 = register_and_login(client, "TV thường 103")
    u104 = register_and_login(client, "Người ngoài 104")

    # Sự kiện cá nhân để kiểm tra API-08 từ chối sự kiện không phải nhóm.
    personal_ev = client.post(
        "/api/events",
        headers=u101["headers"],
        json={
            "tieuDe": "Việc riêng",
            "ngayBatDau": "2026-12-25",
            "ngayKetThuc": "2026-12-25",
        },
    ).json()
    reject_personal = client.put(
        f"/api/events/{personal_ev['maSuKien']}/viewers",
        headers=u101["headers"],
        json={"cheDoXem": "CongKhai"},
    )
    assert reject_personal.status_code == 422
    assert reject_personal.json()["maLoi"] == "KHONG_PHAI_SU_KIEN_NHOM"

    gid = client.post(
        "/api/groups",
        headers=u101["headers"],
        json={"tenNhom": "Nhóm 10", "moLichChung": False},
    ).json()["maNhom"]
    for member in (u102, u103):
        assert (
            client.post(
                f"/api/groups/{gid}/members",
                headers=u101["headers"],
                json={"maND": member["id"]},
            ).status_code
            == 201
        )

    # Tạo sự kiện GioiHan (chọn 102) và CongKhai.
    ev_lim = client.post(
        "/api/events",
        headers=u101["headers"],
        json={
            "maNhom": gid,
            "tieuDe": "Họp kín",
            "ngayBatDau": "2026-12-25",
            "ngayKetThuc": "2026-12-25",
            "cheDoXem": "GioiHan",
            "danhSachNguoiXem": [u102["id"]],
        },
    )
    assert ev_lim.status_code == 201, ev_lim.text
    lim_id = ev_lim.json()["maSuKien"]
    assert ev_lim.json()["danhSachNguoiXem"] == [u102["id"]]

    ev_pub = client.post(
        "/api/events",
        headers=u101["headers"],
        json={
            "maNhom": gid,
            "tieuDe": "Họp chung",
            "ngayBatDau": "2026-12-26",
            "ngayKetThuc": "2026-12-26",
            "cheDoXem": "CongKhai",
        },
    )
    assert ev_pub.status_code == 201
    pub_id = ev_pub.json()["maSuKien"]

    # Gắn note vào sự kiện GioiHan để kiểm tra ACL lan sang notes.
    ev_note = client.post(
        "/api/notes",
        headers=u101["headers"],
        json={"maSuKien": lim_id, "noiDung": "Tài liệu mật"},
    )
    assert ev_note.status_code == 201

    params = {
        "maNhom": gid,
        "from": "2026-12-24T00:00:00+07:00",
        "to": "2026-12-28T00:00:00+07:00",
    }

    # moLichChung = False:
    # 101 thấy cả 2 + danhSachNguoiXem
    r101 = client.get("/api/events", headers=u101["headers"], params=params).json()
    assert {e["maSuKien"] for e in r101} == {lim_id, pub_id}
    assert next(e for e in r101 if e["maSuKien"] == lim_id)["danhSachNguoiXem"] == [u102["id"]]

    # 102 thấy GioiHan ngay cả khi lịch chung tắt, KHÔNG nhận danhSachNguoiXem
    r102 = client.get("/api/events", headers=u102["headers"], params=params).json()
    assert [e["maSuKien"] for e in r102] == [lim_id]
    assert r102[0]["danhSachNguoiXem"] is None
    assert client.get(f"/api/events/{lim_id}", headers=u102["headers"]).json()["danhSachNguoiXem"] is None
    assert client.get(f"/api/events/{pub_id}", headers=u102["headers"]).status_code == 403
    assert len(client.get("/api/notes", headers=u102["headers"], params={"maSuKien": lim_id}).json()) == 1

    # 103 không thấy sự kiện nào khi lịch chung tắt
    assert client.get("/api/events", headers=u103["headers"], params=params).json() == []
    assert client.get(f"/api/events/{lim_id}", headers=u103["headers"]).status_code == 403
    assert client.get("/api/notes", headers=u103["headers"], params={"maSuKien": lim_id}).status_code == 403

    # 104 bị chặn hoàn toàn
    assert client.get("/api/events", headers=u104["headers"], params=params).status_code == 403
    assert client.get(f"/api/events/{lim_id}", headers=u104["headers"]).status_code == 403

    # Bật moLichChung = True qua PATCH API-13 (thành viên thường bị 403)
    assert (
        client.patch(
            f"/api/groups/{gid}/sharing",
            headers=u102["headers"],
            json={"moLichChung": True},
        ).status_code
        == 403
    )
    patched = client.patch(
        f"/api/groups/{gid}/sharing",
        headers=u101["headers"],
        json={"moLichChung": True},
    )
    assert patched.status_code == 200
    assert patched.json()["moLichChung"] is True

    assert {
        e["maSuKien"] for e in client.get("/api/events", headers=u102["headers"], params=params).json()
    } == {lim_id, pub_id}
    assert [
        e["maSuKien"] for e in client.get("/api/events", headers=u103["headers"], params=params).json()
    ] == [pub_id]

    # Người ngoài nhóm không thể được chỉ định làm người xem.
    bad_viewer = client.put(
        f"/api/events/{lim_id}/viewers",
        headers=u101["headers"],
        json={"cheDoXem": "GioiHan", "danhSachMaND": [u104["id"]]},
    )
    assert bad_viewer.status_code == 422
    assert bad_viewer.json()["maLoi"] == "NGUOI_XEM_KHONG_THUOC_NHOM"

    # Thành viên thường không được gọi API-08.
    assert (
        client.put(
            f"/api/events/{lim_id}/viewers",
            headers=u102["headers"],
            json={"cheDoXem": "CongKhai"},
        ).status_code
        == 403
    )

    # Thu hồi 102, cấp cho 103.
    swapped = client.put(
        f"/api/events/{lim_id}/viewers",
        headers=u101["headers"],
        json={"cheDoXem": "GioiHan", "danhSachMaND": [u103["id"]]},
    )
    assert swapped.status_code == 200
    assert swapped.json()["danhSachNguoiXem"] == [u103["id"]]
    assert client.get(f"/api/events/{lim_id}", headers=u102["headers"]).status_code == 403
    assert client.get("/api/notes", headers=u102["headers"], params={"maSuKien": lim_id}).status_code == 403
    assert client.get(f"/api/events/{lim_id}", headers=u103["headers"]).status_code == 200

    # Đổi GioiHan -> CongKhai sẽ xóa danh sách người xem.
    opened = client.put(
        f"/api/events/{lim_id}/viewers",
        headers=u101["headers"],
        json={"cheDoXem": "CongKhai"},
    )
    assert opened.status_code == 200
    assert opened.json()["cheDoXem"] == "CongKhai"
    assert opened.json()["danhSachNguoiXem"] == []

    # Cấp lại GioiHan cho 102 rồi xóa 102 khỏi nhóm -> quyền xem tự mất theo cascade.
    client.put(
        f"/api/events/{lim_id}/viewers",
        headers=u101["headers"],
        json={"cheDoXem": "GioiHan", "danhSachMaND": [u102["id"]]},
    )
    assert client.delete(f"/api/groups/{gid}/members/{u102['id']}", headers=u101["headers"]).status_code == 204
    assert client.get(f"/api/events/{lim_id}", headers=u102["headers"]).status_code == 403
    assert client.get(f"/api/events/{lim_id}", headers=u101["headers"]).json()["danhSachNguoiXem"] == []


def test_group_events_and_notes_crud_and_permissions(client: TestClient):
    leader = register_and_login(client, "Trưởng nhóm")
    member = register_and_login(client, "Thành viên")
    outsider = register_and_login(client, "Người ngoài")

    gid = client.post(
        "/api/groups",
        headers=leader["headers"],
        json={"tenNhom": "Nhóm Dev", "moLichChung": True},
    ).json()["maNhom"]
    client.post(f"/api/groups/{gid}/members", headers=leader["headers"], json={"maND": member["id"]})

    dates = {"ngayBatDau": "2026-12-31", "ngayKetThuc": "2027-01-01"}

    # Thành viên thường bị chặn tạo/sửa/xóa sự kiện và ghi chú nhóm.
    assert (
        client.post(
            "/api/events",
            headers=member["headers"],
            json={**dates, "maNhom": gid, "tieuDe": "TV tạo"},
        ).status_code
        == 403
    )
    ev = client.post(
        "/api/events",
        headers=leader["headers"],
        json={**dates, "maNhom": gid, "tieuDe": "Cũ", "moTa": "Giữ lại", "muiGio": "America/New_York"},
    )
    assert ev.status_code == 201
    eid = ev.json()["maSuKien"]

    assert (
        client.put(
            f"/api/events/{eid}",
            headers=member["headers"],
            json={**dates, "tieuDe": "TV sửa"},
        ).status_code
        == 403
    )
    assert client.delete(f"/api/events/{eid}", headers=member["headers"]).status_code == 403

    # PUT bảo toàn muiGio & moTa khi bỏ trống; chặn RiengTu và sai thứ tự thời gian.
    bad_mode = client.put(
        f"/api/events/{eid}",
        headers=leader["headers"],
        json={**dates, "tieuDe": "Sai mode", "cheDoXem": "RiengTu"},
    )
    assert bad_mode.status_code == 422

    bad_order = client.put(
        f"/api/events/{eid}",
        headers=leader["headers"],
        json={"ngayBatDau": "2027-01-02", "ngayKetThuc": "2027-01-01", "tieuDe": "Sai ngày"},
    )
    assert bad_order.status_code == 422

    preserved = client.put(
        f"/api/events/{eid}",
        headers=leader["headers"],
        json={**dates, "tieuDe": "Mới"},
    )
    assert preserved.status_code == 200
    assert preserved.json()["tieuDe"] == "Mới"
    assert preserved.json()["muiGio"] == "America/New_York"
    assert preserved.json()["moTa"] == "Giữ lại"

    cleared = client.put(
        f"/api/events/{eid}",
        headers=leader["headers"],
        json={**dates, "tieuDe": "Mới 2", "moTa": None},
    )
    assert cleared.status_code == 200
    assert cleared.json()["moTa"] is None

    # Ghi chú nhóm & ghi chú sự kiện nhóm.
    assert (
        client.post(
            "/api/notes",
            headers=member["headers"],
            json={"maNhom": gid, "noiDung": "TV viết note nhóm"},
        ).status_code
        == 403
    )
    gn = client.post(
        "/api/notes",
        headers=leader["headers"],
        json={"maNhom": gid, "noiDung": "Note nhóm"},
    )
    assert gn.status_code == 201
    gn_id = gn.json()["maGhiChu"]

    assert (
        client.get(
            "/api/notes",
            headers=leader["headers"],
            params={"maNhom": gid, "maSuKien": eid},
        ).status_code
        == 400
    )
    assert len(client.get("/api/notes", headers=member["headers"], params={"maNhom": gid}).json()) == 1
    assert client.get("/api/notes", headers=outsider["headers"], params={"maNhom": gid}).status_code == 403
    assert client.put(f"/api/notes/{gn_id}", headers=member["headers"], json={"noiDung": "Sửa"}).status_code == 403
    assert client.delete(f"/api/notes/{gn_id}", headers=member["headers"]).status_code == 403
    assert client.put(f"/api/notes/{gn_id}", headers=leader["headers"], json={"noiDung": "Đã sửa"}).json()["noiDung"] == "Đã sửa"
    assert client.delete(f"/api/notes/{gn_id}", headers=leader["headers"]).status_code == 204

    en = client.post(
        "/api/notes",
        headers=leader["headers"],
        json={"maSuKien": eid, "noiDung": "Note sự kiện nhóm"},
    )
    assert en.status_code == 201
    en_id = en.json()["maGhiChu"]
    assert client.put(f"/api/notes/{en_id}", headers=member["headers"], json={"noiDung": "TV sửa"}).status_code == 403

    # Xóa sự kiện nhóm -> xóa mềm và xóa note con.
    assert client.delete(f"/api/events/{eid}", headers=leader["headers"]).status_code == 204
    assert client.get(f"/api/events/{eid}", headers=leader["headers"]).status_code == 404
    assert client.put(f"/api/notes/{en_id}", headers=leader["headers"], json={"noiDung": "x"}).status_code == 404


def test_body_non_positive_ids_return_400(client: TestClient):
    leader = register_and_login(client, "Trưởng nhóm")
    gid = client.post(
        "/api/groups", headers=leader["headers"], json={"tenNhom": "Nhóm ID"}
    ).json()["maNhom"]

    checks = [
        client.post(
            "/api/events",
            headers=leader["headers"],
            json={
                "maNhom": 0,
                "tieuDe": "Sai",
                "ngayBatDau": "2026-12-25",
                "ngayKetThuc": "2026-12-25",
            },
        ),
        client.post(
            "/api/notes",
            headers=leader["headers"],
            json={"maNhom": 0, "noiDung": "Sai"},
        ),
        client.post(
            "/api/notes",
            headers=leader["headers"],
            json={"maSuKien": 0, "noiDung": "Sai"},
        ),
        client.post(
            f"/api/groups/{gid}/members",
            headers=leader["headers"],
            json={"maND": 0},
        ),
    ]
    for resp in checks:
        assert resp.status_code == 400, resp.text
        assert resp.json()["maLoi"] == "DU_LIEU_KHONG_HOP_LE"
