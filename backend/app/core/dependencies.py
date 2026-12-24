"""Xác thực access token và lấy danh tính người dùng."""
from dataclasses import dataclass
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.user import User

bearer = HTTPBearer(auto_error=False, bearerFormat="JWT")


@dataclass(frozen=True)
class CurrentUser:
    user_id: int


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
    db: Annotated[Session, Depends(get_db)],
) -> CurrentUser:
    unauthorized = HTTPException(status_code=401, headers={"WWW-Authenticate": "Bearer"})
    if credentials is None or settings.JWT_SECRET_KEY is None:
        raise unauthorized
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.JWT_SECRET_KEY.get_secret_value(),
            algorithms=["HS256"],
            options={"require": ["sub", "exp", "token_type"]},
        )
        subject = payload["sub"]
        if (payload["token_type"] != "access" or type(payload["exp"]) is not int
                or not isinstance(subject, str) or not subject.isascii()
                or not subject.isdecimal() or subject.startswith("0")
                or len(subject) > 19):
            raise unauthorized
        user_id = int(subject)
        if user_id > 9223372036854775807:
            raise unauthorized
    except (jwt.InvalidTokenError, ValueError, TypeError, OverflowError):
        raise unauthorized from None
    if db.get(User, user_id) is None:
        raise unauthorized
    return CurrentUser(user_id=user_id)
