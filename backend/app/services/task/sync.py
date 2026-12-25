"""TSK-04: Đồng bộ hai chiều lịch cá nhân và lịch nhóm với Google Calendar API v3."""
from datetime import date, datetime, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.enums import CheDoXem, TrangThaiDongBo
from app.models.event import ScheduleEvent
from app.models.sync_log import GoogleSyncLog
from app.schemas.sync import SyncRequest, SyncResultDto
from app.services.entity import event_viewers as viewer_entity
from app.services.entity import group_members as member_entity
from app.services.entity import personal as event_entity
from app.services.entity import sync_logs as sync_log_entity
from app.services.entity import users as user_entity
from app.services.task import google_oauth
from app.services.task.groups import require_leader
from app.services.utility.errors import AppError
from app.services.utility.google_calendar_adapter import (
    BatchItemResult,
    CalendarEventPayload,
    SyncTokenExpiredError,
    google_end_date_to_inclusive,
)


def _parse_rfc3339(raw: str | None) -> datetime | None:
    if not isinstance(raw, str) or not raw.strip():
        return None
    text = raw.strip()
    if text.endswith(("Z", "z")):
        text = text[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(text)
    except ValueError:
        return None
    if dt.tzinfo is None:
        return None
    return dt


def _safe_timezone(raw: str | None, fallback: str) -> str:
    if not isinstance(raw, str) or not raw.strip() or len(raw.strip()) > 100:
        return fallback
    candidate = raw.strip()
    try:
        ZoneInfo(candidate)
    except (KeyError, ValueError, OSError):
        return fallback
    return candidate


def _parse_google_event(item: dict[str, Any], default_tz: str) -> dict[str, Any] | None:
    start = item.get("start")
    end = item.get("end")
    if not isinstance(start, dict) or not isinstance(end, dict):
        return None

    summary = item.get("summary")
    tieu_de = summary.strip()[:255] if isinstance(summary, str) and summary.strip() else "(Không có tiêu đề)"
    raw_desc = item.get("description")
    mo_ta = raw_desc if isinstance(raw_desc, str) and raw_desc != "" else None
    etag = item.get("etag") if isinstance(item.get("etag"), str) else None
    updated = _parse_rfc3339(item.get("updated"))

    if "date" in start and "date" in end:
        try:
            ngay_bat_dau = date.fromisoformat(start["date"])
            ngay_ket_thuc = google_end_date_to_inclusive(end["date"])
        except (TypeError, ValueError):
            return None
        if ngay_ket_thuc < ngay_bat_dau:
            return None
        return {
            "tieu_de": tieu_de,
            "mo_ta": mo_ta,
            "gio_bat_dau": None,
            "gio_ket_thuc": None,
            "ngay_bat_dau": ngay_bat_dau,
            "ngay_ket_thuc": ngay_ket_thuc,
            "mui_gio": _safe_timezone(start.get("timeZone"), default_tz),
            "etag": etag,
            "ngay_sua_google": updated,
        }

    if "dateTime" in start and "dateTime" in end:
        gio_bat_dau = _parse_rfc3339(start.get("dateTime"))
        gio_ket_thuc = _parse_rfc3339(end.get("dateTime"))
        if gio_bat_dau is None or gio_ket_thuc is None or gio_ket_thuc <= gio_bat_dau:
            return None
        return {
            "tieu_de": tieu_de,
            "mo_ta": mo_ta,
            "gio_bat_dau": gio_bat_dau,
            "gio_ket_thuc": gio_ket_thuc,
            "ngay_bat_dau": None,
            "ngay_ket_thuc": None,
            "mui_gio": _safe_timezone(start.get("timeZone") or end.get("timeZone"), default_tz),
            "etag": etag,
            "ngay_sua_google": updated,
        }

    return None


def _add_log(
    db: Session,
    *,
    user_id: int,
    calendar_id: str,
    thao_tac: str,
    trang_thai: str,
    started_at: datetime,
    event_id: int | None = None,
    sync_token: str | None = None,
    ma_loi: str | None = None,
    noi_dung_loi: str | None = None,
    gio_thu_lai: datetime | None = None,
) -> GoogleSyncLog:
    log = GoogleSyncLog(
        ma_nd=user_id,
        ma_su_kien=event_id,
        ma_lich_google=calendar_id,
        thao_tac=thao_tac[:30],
        nguon_dong_bo="ThuCong",
        trang_thai=trang_thai[:20],
        sync_token=sync_token,
        gio_bat_dau=started_at,
        gio_ket_thuc=datetime.now(timezone.utc),
        ma_loi=ma_loi[:50] if ma_loi else None,
        noi_dung_loi=noi_dung_loi,
        gio_thu_lai=gio_thu_lai,
    )
    return sync_log_entity.add_log(db, log)


def _commit_or_rollback(db: Session) -> None:
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise


def _sync_group_acl(
    db: Session,
    *,
    user_id: int,
    group_id: int,
    leader_id: int,
    open_calendar: bool,
    calendar_id: str,
    adapter: Any,
) -> int:
    members = member_entity.list_members(db, group_id)
    users_map = user_entity.list_users_by_ids(db, [m.ma_nd for m in members])
    member_google_emails = sorted(
        {
            user.email_google.strip().lower()
            for uid, user in users_map.items()
            if uid != leader_id and user.email_google and user.email_google.strip()
        }
    )
    if not member_google_emails:
        return 0

    started = datetime.now(timezone.utc)
    try:
        rules = adapter.list_acl_rules(calendar_id)
        existing_user_rules: dict[str, tuple[str, str]] = {}
        for rule in rules:
            scope = rule.get("scope") if isinstance(rule, dict) else None
            if (
                isinstance(scope, dict)
                and scope.get("type") == "user"
                and isinstance(scope.get("value"), str)
                and isinstance(rule.get("id"), str)
            ):
                existing_user_rules[scope["value"].strip().lower()] = (
                    rule["id"],
                    str(rule.get("role") or ""),
                )

        if open_calendar:
            for email in member_google_emails:
                if email not in existing_user_rules or existing_user_rules[email][1] == "none":
                    adapter.grant_acl(
                        calendar_id,
                        role="reader",
                        scope_type="user",
                        scope_value=email,
                    )
        else:
            for email in member_google_emails:
                if email in existing_user_rules:
                    rule_id, role = existing_user_rules[email]
                    if role != "owner":
                        adapter.revoke_acl(calendar_id, rule_id)
    except AppError:
        _add_log(
            db,
            user_id=user_id,
            calendar_id=calendar_id,
            thao_tac="DongBo_ACL",
            trang_thai="ThatBai",
            started_at=started,
            ma_loi="LOI_GOOGLE",
            noi_dung_loi="Không thể đồng bộ quyền lịch nhóm.",
            gio_thu_lai=datetime.now(timezone.utc) + timedelta(minutes=5),
        )
        _commit_or_rollback(db)
        return 1

    _add_log(
        db,
        user_id=user_id,
        calendar_id=calendar_id,
        thao_tac="DongBo_ACL",
        trang_thai="ThanhCong",
        started_at=started,
    )
    _commit_or_rollback(db)
    return 0


def _pull_events(
    db: Session,
    *,
    user_id: int,
    group_id: int | None,
    calendar_id: str,
    adapter: Any,
) -> tuple[int, int, int]:
    pulled = 0
    conflicts = 0
    errors = 0

    last_token = sync_log_entity.get_latest_sync_token(db, user_id, calendar_id)
    started = datetime.now(timezone.utc)
    try:
        items, next_sync_token = adapter.list_events(
            calendar_id,
            sync_token=last_token,
            single_events=False,
            show_deleted=bool(last_token),
        )
    except SyncTokenExpiredError:
        _add_log(
            db,
            user_id=user_id,
            calendar_id=calendar_id,
            thao_tac="KeoVe",
            trang_thai="ThatBai",
            started_at=started,
            ma_loi="SYNC_TOKEN_410",
            noi_dung_loi="Sync token hết hạn, chuyển sang đồng bộ đầy đủ.",
        )
        _commit_or_rollback(db)
        started = datetime.now(timezone.utc)
        try:
            items, next_sync_token = adapter.list_events(
                calendar_id,
                sync_token=None,
                single_events=False,
                show_deleted=False,
            )
        except AppError:
            _add_log(
                db,
                user_id=user_id,
                calendar_id=calendar_id,
                thao_tac="KeoVe",
                trang_thai="ThatBai",
                started_at=started,
                ma_loi="LOI_GOOGLE",
                noi_dung_loi="Không thể đọc thay đổi từ Google Calendar.",
                gio_thu_lai=datetime.now(timezone.utc) + timedelta(minutes=5),
            )
            _commit_or_rollback(db)
            raise AppError("LOI_GOOGLE") from None
    except AppError:
        _add_log(
            db,
            user_id=user_id,
            calendar_id=calendar_id,
            thao_tac="KeoVe",
            trang_thai="ThatBai",
            started_at=started,
            ma_loi="LOI_GOOGLE",
            noi_dung_loi="Không thể đọc thay đổi từ Google Calendar.",
            gio_thu_lai=datetime.now(timezone.utc) + timedelta(minutes=5),
        )
        _commit_or_rollback(db)
        raise

    now = datetime.now(timezone.utc)
    default_tz = settings.GOOGLE_CALENDAR_DEFAULT_TZ
    try:
        for item in items:
            if not isinstance(item, dict):
                continue
            google_id = item.get("id")
            if not isinstance(google_id, str) or not google_id:
                continue
            local = event_entity.find_event_by_google_id(db, calendar_id, google_id)

            if item.get("status") == "cancelled":
                if local is None or local.ngay_xoa is not None:
                    continue
                if local.trang_thai_dong_bo in (
                    TrangThaiDongBo.ChoDongBo,
                    TrangThaiDongBo.LoiDongBo,
                ):
                    local.trang_thai_dong_bo = TrangThaiDongBo.ChoDoiSoat
                    conflicts += 1
                    _add_log(
                        db,
                        user_id=user_id,
                        event_id=local.ma_su_kien,
                        calendar_id=calendar_id,
                        thao_tac="KeoVe",
                        trang_thai="ChoDoiSoat",
                        started_at=started,
                        ma_loi="XUNG_DOT_DONG_BO",
                        noi_dung_loi="Sự kiện bị xóa trên Google khi cục bộ có thay đổi chưa đẩy.",
                    )
                elif local.trang_thai_dong_bo == TrangThaiDongBo.DaDongBo:
                    local.ngay_xoa = now
                    if isinstance(item.get("etag"), str):
                        local.etag = item["etag"]
                    local.ngay_sua_google = _parse_rfc3339(item.get("updated")) or now
                    event_entity.delete_event_children(db, local.ma_su_kien)
                    pulled += 1
                continue

            parsed = _parse_google_event(item, default_tz)
            if parsed is None:
                errors += 1
                _add_log(
                    db,
                    user_id=user_id,
                    event_id=local.ma_su_kien if local else None,
                    calendar_id=calendar_id,
                    thao_tac="KeoVe",
                    trang_thai="ThatBai",
                    started_at=started,
                    ma_loi="DU_LIEU_GOOGLE_KHONG_HOP_LE",
                    noi_dung_loi="Dữ liệu thời gian từ Google không hợp lệ.",
                )
                continue

            if local is None:
                new_event = ScheduleEvent(
                    ma_nguoi_tao=user_id,
                    ma_nhom=group_id,
                    tieu_de=parsed["tieu_de"],
                    mo_ta=parsed["mo_ta"],
                    gio_bat_dau=parsed["gio_bat_dau"],
                    gio_ket_thuc=parsed["gio_ket_thuc"],
                    ngay_bat_dau=parsed["ngay_bat_dau"],
                    ngay_ket_thuc=parsed["ngay_ket_thuc"],
                    mui_gio=parsed["mui_gio"],
                    che_do_xem=CheDoXem.CongKhai if group_id is not None else CheDoXem.RiengTu,
                    ma_lich_google=calendar_id,
                    ma_su_kien_google=google_id,
                    etag=parsed["etag"],
                    ngay_sua_google=parsed["ngay_sua_google"],
                    trang_thai_dong_bo=TrangThaiDongBo.DaDongBo,
                )
                event_entity.add(db, new_event)
                pulled += 1
                continue

            if (
                local.trang_thai_dong_bo == TrangThaiDongBo.DaDongBo
                and local.ngay_xoa is None
                and parsed["etag"] is not None
                and parsed["etag"] == local.etag
            ):
                continue

            if local.trang_thai_dong_bo in (
                TrangThaiDongBo.ChoDongBo,
                TrangThaiDongBo.LoiDongBo,
            ):
                if parsed["etag"] is None or parsed["etag"] != local.etag:
                    local.trang_thai_dong_bo = TrangThaiDongBo.ChoDoiSoat
                    conflicts += 1
                    _add_log(
                        db,
                        user_id=user_id,
                        event_id=local.ma_su_kien,
                        calendar_id=calendar_id,
                        thao_tac="KeoVe",
                        trang_thai="ChoDoiSoat",
                        started_at=started,
                        ma_loi="XUNG_DOT_DONG_BO",
                        noi_dung_loi="Cả hai phía đều có chỉnh sửa, cần đối soát.",
                    )
                continue

            if local.trang_thai_dong_bo == TrangThaiDongBo.ChoDoiSoat:
                continue

            local.tieu_de = parsed["tieu_de"]
            local.mo_ta = parsed["mo_ta"]
            local.gio_bat_dau = parsed["gio_bat_dau"]
            local.gio_ket_thuc = parsed["gio_ket_thuc"]
            local.ngay_bat_dau = parsed["ngay_bat_dau"]
            local.ngay_ket_thuc = parsed["ngay_ket_thuc"]
            local.mui_gio = parsed["mui_gio"]
            local.etag = parsed["etag"]
            local.ngay_sua_google = parsed["ngay_sua_google"]
            local.ngay_xoa = None
            local.trang_thai_dong_bo = TrangThaiDongBo.DaDongBo
            pulled += 1

        _add_log(
            db,
            user_id=user_id,
            calendar_id=calendar_id,
            thao_tac="KeoVe",
            trang_thai="ThanhCong",
            started_at=started,
            sync_token=next_sync_token,
        )
        db.commit()
    except Exception:
        db.rollback()
        raise

    return pulled, conflicts, errors


def _build_push_payload(
    event: ScheduleEvent,
    *,
    is_group: bool,
    is_update: bool,
    viewer_emails: list[str] | None,
) -> CalendarEventPayload:
    kwargs: dict[str, Any] = {
        "tieu_de": event.tieu_de,
        "ngay_bat_dau": event.ngay_bat_dau,
        "ngay_ket_thuc": event.ngay_ket_thuc,
        "gio_bat_dau": event.gio_bat_dau,
        "gio_ket_thuc": event.gio_ket_thuc,
        "mui_gio": event.mui_gio or settings.GOOGLE_CALENDAR_DEFAULT_TZ,
    }
    if is_update or event.mo_ta is not None:
        kwargs["mo_ta"] = event.mo_ta

    if is_group:
        if event.che_do_xem == CheDoXem.GioiHan:
            kwargs["visibility"] = "private"
            kwargs["email_nguoi_xem"] = viewer_emails or []
        else:
            kwargs["visibility"] = "default"
            if is_update:
                kwargs["email_nguoi_xem"] = []
    else:
        kwargs["visibility"] = "default"

    return CalendarEventPayload(**kwargs)


def _push_events(
    db: Session,
    *,
    user_id: int,
    group_id: int | None,
    calendar_id: str,
    adapter: Any,
) -> tuple[int, int]:
    pushed = 0
    errors = 0
    is_group = group_id is not None

    candidates = event_entity.list_events_for_sync_push(
        db, user_id=user_id, group_id=group_id
    )
    if not candidates:
        return 0, 0

    deleted_local_only = [
        ev for ev in candidates if ev.ngay_xoa is not None and not ev.ma_su_kien_google
    ]
    deleted_remote = [
        ev for ev in candidates if ev.ngay_xoa is not None and ev.ma_su_kien_google
    ]
    upserts = [ev for ev in candidates if ev.ngay_xoa is None]

    viewer_emails_by_event: dict[int, list[str]] = {}
    if is_group and upserts:
        limited_ids = [ev.ma_su_kien for ev in upserts if ev.che_do_xem == CheDoXem.GioiHan]
        if limited_ids:
            viewers_map = viewer_entity.list_viewer_ids_by_event_ids(db, limited_ids)
            all_viewer_ids = list({uid for ids in viewers_map.values() for uid in ids})
            users_map = user_entity.list_users_by_ids(db, all_viewer_ids)
            for eid, uids in viewers_map.items():
                viewer_emails_by_event[eid] = [
                    users_map[uid].email_google
                    for uid in uids
                    if uid in users_map and users_map[uid].email_google
                ]

    operations: list[tuple[str, str | None, CalendarEventPayload]] = []
    upsert_map: dict[int, tuple[ScheduleEvent, bool]] = {}
    for ev in upserts:
        is_update = bool(ev.ma_su_kien_google)
        payload = _build_push_payload(
            ev,
            is_group=is_group,
            is_update=is_update,
            viewer_emails=viewer_emails_by_event.get(ev.ma_su_kien),
        )
        operations.append((str(ev.ma_su_kien), ev.ma_su_kien_google, payload))
        upsert_map[ev.ma_su_kien] = (ev, is_update)

    started = datetime.now(timezone.utc)
    # Gọi mạng ngoài giao dịch ghi SQL.
    delete_outcomes: list[tuple[ScheduleEvent, bool]] = []
    for ev in deleted_remote:
        try:
            adapter.delete_event(calendar_id, ev.ma_su_kien_google)
            delete_outcomes.append((ev, True))
        except AppError:
            delete_outcomes.append((ev, False))

    batch_results: list[BatchItemResult] = []
    if operations:
        try:
            batch_results = adapter.batch_upsert_events(calendar_id, operations)
        except AppError:
            batch_results = [
                BatchItemResult(
                    request_id=req_id,
                    success=False,
                    error_type="LOI_GOOGLE",
                )
                for req_id, _, _ in operations
            ]

    retry_at = datetime.now(timezone.utc) + timedelta(minutes=5)
    try:
        for ev in deleted_local_only:
            ev.trang_thai_dong_bo = TrangThaiDongBo.DaDongBo

        for ev, ok in delete_outcomes:
            if ok:
                ev.trang_thai_dong_bo = TrangThaiDongBo.DaDongBo
                pushed += 1
                _add_log(
                    db,
                    user_id=user_id,
                    event_id=ev.ma_su_kien,
                    calendar_id=calendar_id,
                    thao_tac="DayLen_Xoa",
                    trang_thai="ThanhCong",
                    started_at=started,
                )
            else:
                ev.trang_thai_dong_bo = TrangThaiDongBo.LoiDongBo
                errors += 1
                _add_log(
                    db,
                    user_id=user_id,
                    event_id=ev.ma_su_kien,
                    calendar_id=calendar_id,
                    thao_tac="DayLen_Xoa",
                    trang_thai="ThatBai",
                    started_at=started,
                    ma_loi="LOI_GOOGLE",
                    noi_dung_loi="Không thể xóa sự kiện trên Google Calendar.",
                    gio_thu_lai=retry_at,
                )

        for res in batch_results:
            entry = upsert_map.get(int(res.request_id))
            if entry is None:
                continue
            ev, is_update = entry
            op_name = "DayLen_Sua" if is_update else "DayLen_Tao"
            response_id = (
                res.response.get("id")
                if res.success and isinstance(res.response, dict)
                else None
            )
            if isinstance(response_id, str) and response_id:
                ev.ma_lich_google = calendar_id
                ev.ma_su_kien_google = response_id
                if isinstance(res.response.get("etag"), str):
                    ev.etag = res.response["etag"]
                parsed_updated = _parse_rfc3339(res.response.get("updated"))
                if parsed_updated is not None:
                    ev.ngay_sua_google = parsed_updated
                ev.trang_thai_dong_bo = TrangThaiDongBo.DaDongBo
                pushed += 1
                _add_log(
                    db,
                    user_id=user_id,
                    event_id=ev.ma_su_kien,
                    calendar_id=calendar_id,
                    thao_tac=op_name,
                    trang_thai="ThanhCong",
                    started_at=started,
                )
            else:
                ev.trang_thai_dong_bo = TrangThaiDongBo.LoiDongBo
                errors += 1
                ma_loi = (
                    f"HTTP_{res.status_code}"
                    if res.status_code
                    else (res.error_type or "LOI_GOOGLE")[:50]
                )
                _add_log(
                    db,
                    user_id=user_id,
                    event_id=ev.ma_su_kien,
                    calendar_id=calendar_id,
                    thao_tac=op_name,
                    trang_thai="ThatBai",
                    started_at=started,
                    ma_loi=ma_loi,
                    noi_dung_loi="Không thể đẩy sự kiện lên Google Calendar.",
                    gio_thu_lai=retry_at,
                )

        db.commit()
    except Exception:
        db.rollback()
        raise

    return pushed, errors


def sync_google(db: Session, user_id: int, request: SyncRequest) -> SyncResultDto:
    pushed = 0
    pulled = 0
    conflicts = 0
    errors = 0

    group_id: int | None = None
    group_leader_id: int | None = None
    group_open = False

    if request.ma_nhom is None:
        calendar_id, adapter = google_oauth.personal_calendar(db, user_id)
    else:
        group = require_leader(db, user_id, request.ma_nhom)
        group_id = group.ma_nhom
        group_leader_id = group.ma_truong_nhom
        group_open = bool(group.mo_lich_chung)
        group_name = group.ten_nhom
        group_calendar_id = group.ma_lich_google

        _, adapter = google_oauth.personal_calendar(db, user_id)
        if group_calendar_id is None:
            started = datetime.now(timezone.utc)
            created = adapter.create_shared_calendar(summary=group_name)
            new_cal_id = created.get("id") if isinstance(created, dict) else None
            if not isinstance(new_cal_id, str) or not new_cal_id:
                raise AppError("LOI_GOOGLE")
            try:
                group.ma_lich_google = new_cal_id
                _add_log(
                    db,
                    user_id=user_id,
                    calendar_id=new_cal_id,
                    thao_tac="TaoLichNhom",
                    trang_thai="ThanhCong",
                    started_at=started,
                )
                db.commit()
            except Exception:
                db.rollback()
                raise
            group_calendar_id = new_cal_id
        calendar_id = group_calendar_id

    if group_id is not None and group_leader_id is not None:
        errors += _sync_group_acl(
            db,
            user_id=user_id,
            group_id=group_id,
            leader_id=group_leader_id,
            open_calendar=group_open,
            calendar_id=calendar_id,
            adapter=adapter,
        )

    if request.huong_dong_bo in ("HaiChieu", "KeoVe"):
        p_pulled, p_conflicts, p_errors = _pull_events(
            db,
            user_id=user_id,
            group_id=group_id,
            calendar_id=calendar_id,
            adapter=adapter,
        )
        pulled += p_pulled
        conflicts += p_conflicts
        errors += p_errors

    if request.huong_dong_bo in ("HaiChieu", "DayLen"):
        p_pushed, p_errors = _push_events(
            db,
            user_id=user_id,
            group_id=group_id,
            calendar_id=calendar_id,
            adapter=adapter,
        )
        pushed += p_pushed
        errors += p_errors

    return SyncResultDto(
        trang_thai="HoanTat" if errors == 0 else "ChuaHoanTat",
        so_su_kien_day_len=pushed,
        so_su_kien_keo_ve=pulled,
        so_cho_doi_soat=conflicts,
        so_loi=errors,
        thoi_diem_dong_bo=datetime.now(timezone.utc),
    )
