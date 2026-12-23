"""Chạy trong thư mục backend: .venv\\Scripts\\python -m pytest tests\\test_muc_4_2.py -v
Mỗi ca chạy trong một transaction rồi hoàn tác, không để lại dữ liệu."""
from datetime import date, datetime, timezone

import pytest
from pydantic import ValidationError
from sqlalchemy import delete, inspect, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import engine
from app.models import EventAllowedViewer, Group, GroupMember, ScheduleEvent, User, WorkNote
from app.schemas import AddMemberRequest, CreateEventRequest, CreateNoteRequest, EventDto, UserDto

GIO = dict(gio_bat_dau=datetime(2026, 12, 25, 2, tzinfo=timezone.utc),
           gio_ket_thuc=datetime(2026, 12, 25, 3, tzinfo=timezone.utc))


@pytest.fixture
def db():
    with engine.connect() as conn:
        tx = conn.begin()
        with Session(conn, join_transaction_mode="create_savepoint") as s:
            yield s
        tx.rollback()


def them(db, obj):
    db.add(obj)
    db.flush()
    return obj


def bi_chan(db, obj, ten_rang_buoc):
    with pytest.raises(IntegrityError) as loi, db.begin_nested():
        them(db, obj)
    assert ten_rang_buoc in str(loi.value)


@pytest.fixture
def dl(db):
    truong = them(db, User(email="truong@test.example", ho_ten="Trưởng", mat_khau_bam="x"))
    tv = them(db, User(email="tv@test.example", ho_ten="Thành viên", mat_khau_bam="x"))
    nhom = them(db, Group(ma_truong_nhom=truong.ma_nd, ten_nhom="Nhóm SOA"))
    them(db, GroupMember(ma_nhom=nhom.ma_nhom, ma_nd=tv.ma_nd))
    sk = them(db, ScheduleEvent(ma_nguoi_tao=truong.ma_nd, ma_nhom=nhom.ma_nhom,
                                tieu_de="Họp", che_do_xem="GioiHan", **GIO))
    return truong, tv, nhom, sk


def test_du_7_bang():
    assert set(inspect(engine).get_table_names()) - {"alembic_version"} == {
        "Users", "Groups", "GroupMembers", "ScheduleEvents",
        "WorkNotes", "EventAllowedViewers", "GoogleSyncLogs", "AuthSessions", "GoogleOAuthStates"}


def test_email_khong_trung(db, dl):
    bi_chan(db, User(email="tv@test.example", ho_ten="B", mat_khau_bam="x"), "Email")


@pytest.mark.parametrize("tg", [
    {}, {"gio_bat_dau": GIO["gio_bat_dau"]}, {"ngay_bat_dau": date(2026, 12, 25)},
    {**GIO, "ngay_bat_dau": date(2026, 12, 25)},
    {"gio_bat_dau": GIO["gio_ket_thuc"], "gio_ket_thuc": GIO["gio_bat_dau"]}])
def test_csdl_chan_thoi_gian_sai(db, dl, tg):
    bi_chan(db, ScheduleEvent(ma_nguoi_tao=dl[0].ma_nd, tieu_de="Sai", **tg), "ck_ScheduleEvents_ThoiGian")


def test_ghi_chu_khong_gan_hai_doi_tuong(db, dl):
    bi_chan(db, WorkNote(ma_nguoi_viet=dl[0].ma_nd, ma_su_kien=dl[3].ma_su_kien,
                         ma_nhom=dl[2].ma_nhom, noi_dung="x"), "ck_WorkNotes_DoiTuong")


def test_nguoi_xem_phai_thuoc_nhom_va_mat_quyen_khi_roi_nhom(db, dl):
    truong, tv, nhom, sk = dl
    # Ở bộ dữ liệu này Trưởng nhóm chưa có dòng trong GroupMembers.
    bi_chan(db, EventAllowedViewer(ma_su_kien=sk.ma_su_kien, ma_nd=truong.ma_nd, ma_nhom=nhom.ma_nhom),
            "fk_EventAllowedViewers_GroupMembers")
    them(db, EventAllowedViewer(ma_su_kien=sk.ma_su_kien, ma_nd=tv.ma_nd, ma_nhom=nhom.ma_nhom))
    db.execute(delete(GroupMember).where(GroupMember.ma_nd == tv.ma_nd))
    assert db.scalars(select(EventAllowedViewer.ma_nd)
                      .where(EventAllowedViewer.ma_su_kien == sk.ma_su_kien)).all() == []


def test_nguoi_xem_khong_gan_nham_nhom(db, dl):
    truong, tv, _, sk = dl
    khac = them(db, Group(ma_truong_nhom=truong.ma_nd, ten_nhom="Nhóm khác"))
    them(db, GroupMember(ma_nhom=khac.ma_nhom, ma_nd=tv.ma_nd))
    bi_chan(db, EventAllowedViewer(ma_su_kien=sk.ma_su_kien, ma_nd=tv.ma_nd, ma_nhom=khac.ma_nhom),
            "fk_EventAllowedViewers_ScheduleEvents")


def test_dto_tra_ve_camel_case_va_khong_lo_mat_khau(db, dl):
    db.refresh(dl[1])
    db.refresh(dl[3])
    u = UserDto.model_validate(dl[1]).model_dump(by_alias=True)
    assert u["maND"] == dl[1].ma_nd and u["daLienKetGoogle"] is False
    assert not {"matKhauBam", "refreshToken"} & u.keys()
    e = EventDto.model_validate(dl[3]).model_dump(mode="json", by_alias=True)
    assert e["cheDoXem"] == "GioiHan" and e["trangThaiDongBo"] == "NoiBo"


HOP_LE = {"tieuDe": "Nộp báo cáo", "gioBatDau": "2026-12-25T09:00:00+07:00",
          "gioKetThuc": "2026-12-25T10:30:00+07:00"}


def test_dto_nhan_dung():
    assert CreateEventRequest.model_validate(HOP_LE).mui_gio == "Asia/Ho_Chi_Minh"
    CreateEventRequest.model_validate({"tieuDe": "Nghỉ", "ngayBatDau": "2026-12-25", "ngayKetThuc": "2026-12-25"})
    assert AddMemberRequest.model_validate({"email": "A@Test.example"}).email == "a@test.example"


@pytest.mark.parametrize("lop,du_lieu,ma_loi", [
    (CreateEventRequest, {**HOP_LE, "gioKetThuc": None}, "THOI_GIAN_KHONG_HOP_LE"),
    (CreateEventRequest, {**HOP_LE, "ngayBatDau": "2026-12-25"}, "THOI_GIAN_KHONG_HOP_LE"),
    (CreateEventRequest, {**HOP_LE, "gioBatDau": "2026-12-25T09:00:00"}, "timezone_aware"),
    (CreateEventRequest, {**HOP_LE, "muiGio": "Viet/Nam"}, "MUI_GIO_KHONG_HOP_LE"),
    (CreateEventRequest, {**HOP_LE, "maNhom": 7, "cheDoXem": "RiengTu"}, "CHE_DO_XEM_KHONG_HOP_LE"),
    (CreateEventRequest, {**HOP_LE, "maNhom": 7, "cheDoXem": "GioiHan"}, "CHUA_CHON_NGUOI_XEM"),
    (CreateNoteRequest, {"noiDung": "x", "maSuKien": 1, "maNhom": 1}, "GHI_CHU_HAI_DOI_TUONG"),
    (AddMemberRequest, {}, "THIEU_NGUOI_DUNG"),
])
def test_dto_tu_choi(lop, du_lieu, ma_loi):
    with pytest.raises(ValidationError) as loi:
        lop.model_validate(du_lieu)
    assert loi.value.errors()[0]["type"] == ma_loi
