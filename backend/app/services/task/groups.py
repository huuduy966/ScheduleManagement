"""TSK-07, TSK-08 và phần chia sẻ nhóm của TSK-10. Giao dịch do Task quản lý."""
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.group import Group, GroupMember
from app.schemas.group import (
    AddMemberRequest,
    CreateGroupRequest,
    GroupDto,
    GroupMemberDto,
    UpdateGroupRequest,
    UpdateSharingRequest,
)
from app.services.entity import event_viewers as viewer_entity
from app.services.entity import group_members as member_entity
from app.services.entity import groups as group_entity
from app.services.entity import users as user_entity
from app.services.utility.errors import AppError


def commit(db: Session) -> None:
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise


def require_group(db: Session, group_id: int) -> Group:
    group = group_entity.get_group(db, group_id)
    if group is None:
        raise AppError(404)
    return group


def require_leader(db: Session, user_id: int, group_id: int) -> Group:
    group = require_group(db, group_id)
    if group.ma_truong_nhom != user_id:
        raise AppError("KHONG_PHAI_TRUONG_NHOM")
    return group


def _to_group_dto(group: Group, user_id: int, member_count: int) -> GroupDto:
    return GroupDto(
        ma_nhom=group.ma_nhom,
        ten_nhom=group.ten_nhom,
        ma_truong_nhom=group.ma_truong_nhom,
        la_truong_nhom=group.ma_truong_nhom == user_id,
        mo_lich_chung=group.mo_lich_chung,
        so_thanh_vien=member_count,
        ngay_tao=group.ngay_tao,
        ngay_sua=group.ngay_sua,
    )


def list_groups(db: Session, user_id: int) -> list[GroupDto]:
    group_ids = member_entity.list_group_ids_for_user(db, user_id)
    if not group_ids:
        return []
    groups = group_entity.list_groups_by_ids(db, group_ids)
    counts = member_entity.count_members_by_group_ids(db, group_ids)
    return [_to_group_dto(group, user_id, counts.get(group.ma_nhom, 0)) for group in groups]


def create_group(db: Session, user_id: int, request: CreateGroupRequest) -> GroupDto:
    group = Group(
        ma_truong_nhom=user_id,
        ten_nhom=request.ten_nhom,
        mo_lich_chung=request.mo_lich_chung,
    )
    try:
        group_entity.add_group(db, group)
        member_entity.add_member(db, GroupMember(ma_nhom=group.ma_nhom, ma_nd=user_id))
        commit(db)
    except Exception:
        db.rollback()
        raise
    db.refresh(group)
    return _to_group_dto(group, user_id, 1)


def update_group(
    db: Session, user_id: int, group_id: int, request: UpdateGroupRequest
) -> GroupDto:
    group = require_leader(db, user_id, group_id)
    try:
        group.ten_nhom = request.ten_nhom
        group.mo_lich_chung = request.mo_lich_chung
        commit(db)
    except Exception:
        db.rollback()
        raise
    db.refresh(group)
    counts = member_entity.count_members_by_group_ids(db, [group.ma_nhom])
    return _to_group_dto(group, user_id, counts.get(group.ma_nhom, 0))


def delete_group(db: Session, user_id: int, group_id: int) -> None:
    group = require_leader(db, user_id, group_id)
    try:
        group_entity.delete_group(db, group)
        commit(db)
    except Exception:
        db.rollback()
        raise


def update_sharing(
    db: Session, user_id: int, group_id: int, request: UpdateSharingRequest
) -> GroupDto:
    group = require_leader(db, user_id, group_id)
    try:
        group.mo_lich_chung = request.mo_lich_chung
        commit(db)
    except Exception:
        db.rollback()
        raise
    db.refresh(group)
    counts = member_entity.count_members_by_group_ids(db, [group.ma_nhom])
    return _to_group_dto(group, user_id, counts.get(group.ma_nhom, 0))


def list_members(db: Session, user_id: int, group_id: int) -> list[GroupMemberDto]:
    group = require_leader(db, user_id, group_id)
    members = member_entity.list_members(db, group_id)
    users = user_entity.list_users_by_ids(db, [member.ma_nd for member in members])
    result: list[GroupMemberDto] = []
    for member in members:
        user = users.get(member.ma_nd)
        if user is None:
            continue
        result.append(
            GroupMemberDto(
                ma_nd=user.ma_nd,
                ho_ten=user.ho_ten,
                email=user.email,
                la_truong_nhom=user.ma_nd == group.ma_truong_nhom,
                ngay_tham_gia=member.ngay_tham_gia,
            )
        )
    return result


def add_member(
    db: Session, user_id: int, group_id: int, request: AddMemberRequest
) -> GroupMemberDto:
    group = require_leader(db, user_id, group_id)
    if request.email is not None:
        target_user = user_entity.find_by_email(db, request.email)
    else:
        target_user = user_entity.get_user(db, request.ma_nd)
    if target_user is None:
        raise AppError(404)
    if member_entity.is_member(db, group_id, target_user.ma_nd):
        raise AppError("THANH_VIEN_DA_TON_TAI")
    member = GroupMember(ma_nhom=group_id, ma_nd=target_user.ma_nd)
    try:
        member_entity.add_member(db, member)
        commit(db)
    except IntegrityError as exc:
        db.rollback()
        if getattr(exc.orig, "sqlstate", None) == "23505":
            raise AppError("THANH_VIEN_DA_TON_TAI") from None
        raise
    db.refresh(member)
    return GroupMemberDto(
        ma_nd=target_user.ma_nd,
        ho_ten=target_user.ho_ten,
        email=target_user.email,
        la_truong_nhom=target_user.ma_nd == group.ma_truong_nhom,
        ngay_tham_gia=member.ngay_tham_gia,
    )


def remove_member(db: Session, user_id: int, group_id: int, target_user_id: int) -> None:
    group = require_leader(db, user_id, group_id)
    if target_user_id == group.ma_truong_nhom:
        raise AppError("KHONG_THE_XOA_TRUONG_NHOM")
    member = member_entity.get_member(db, group_id, target_user_id)
    if member is None:
        raise AppError(404)
    try:
        viewer_entity.delete_by_group_member(db, group_id, target_user_id)
        member_entity.remove_member(db, member)
        commit(db)
    except Exception:
        db.rollback()
        raise
