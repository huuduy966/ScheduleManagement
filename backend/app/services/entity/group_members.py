"""ENT-03: Truy vấn dữ liệu bảng GroupMembers, không commit giao dịch."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.group import GroupMember


def get_member(db: Session, group_id: int, user_id: int) -> GroupMember | None:
    return db.get(GroupMember, (group_id, user_id))


def is_member(db: Session, group_id: int, user_id: int) -> bool:
    return get_member(db, group_id, user_id) is not None


def list_group_ids_for_user(db: Session, user_id: int) -> list[int]:
    return list(
        db.scalars(
            select(GroupMember.ma_nhom)
            .where(GroupMember.ma_nd == user_id)
            .order_by(GroupMember.ma_nhom)
        ).all()
    )


def list_member_ids(db: Session, group_id: int) -> set[int]:
    return set(
        db.scalars(
            select(GroupMember.ma_nd).where(GroupMember.ma_nhom == group_id)
        ).all()
    )


def list_members(db: Session, group_id: int) -> list[GroupMember]:
    return list(
        db.scalars(
            select(GroupMember)
            .where(GroupMember.ma_nhom == group_id)
            .order_by(GroupMember.ngay_tham_gia, GroupMember.ma_nd)
        ).all()
    )


def count_members_by_group_ids(db: Session, group_ids: list[int]) -> dict[int, int]:
    if not group_ids:
        return {}
    rows = db.execute(
        select(GroupMember.ma_nhom, func.count())
        .where(GroupMember.ma_nhom.in_(group_ids))
        .group_by(GroupMember.ma_nhom)
    ).all()
    return {group_id: int(count) for group_id, count in rows}


def add_member(db: Session, member: GroupMember) -> GroupMember:
    db.add(member)
    db.flush()
    return member


def remove_member(db: Session, member: GroupMember) -> None:
    db.delete(member)
    db.flush()
