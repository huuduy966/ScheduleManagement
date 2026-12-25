from sqlalchemy import select
from app.models.user import User


def get_user(db, user_id):
    return db.get(User, user_id)


def find_by_email(db, email):
    return db.scalar(select(User).where(User.email == email))


def list_users_by_ids(db, user_ids: list[int]) -> dict[int, User]:
    if not user_ids:
        return {}
    rows = db.scalars(select(User).where(User.ma_nd.in_(user_ids))).all()
    return {user.ma_nd: user for user in rows}


def add_user(db, user):
    db.add(user)
    db.flush()
