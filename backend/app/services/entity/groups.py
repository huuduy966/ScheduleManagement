"""ENT-02: Truy vấn dữ liệu bảng Groups, không commit giao dịch."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.group import Group


def get_group(db: Session, group_id: int) -> Group | None:
    return db.get(Group, group_id)


def list_groups_by_ids(db: Session, group_ids: list[int]) -> list[Group]:
    if not group_ids:
        return []
    return list(
        db.scalars(
            select(Group).where(Group.ma_nhom.in_(group_ids)).order_by(Group.ma_nhom)
        ).all()
    )


def add_group(db: Session, group: Group) -> Group:
    db.add(group)
    db.flush()
    return group


def delete_group(db: Session, group: Group) -> None:
    db.delete(group)
    db.flush()
