from sqlalchemy import select
from app.models.user import User


def get_user(db, user_id):
    return db.get(User, user_id)


def find_by_email(db, email):
    return db.scalar(select(User).where(User.email == email))


def add_user(db, user):
    db.add(user)
    db.flush()
