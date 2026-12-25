"""Đăng ký và xác thực tài khoản nội bộ."""
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import secrets

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.user import User
from app.services.entity import users as user_entity
from app.services.utility.temporary_store import lock, refresh_sessions, revoke_user
from app.schemas.auth import AuthResponse, LoginRequest, RegisterRequest
from app.schemas.user import UserDto
from app.services.utility.errors import AppError

password_hasher = PasswordHasher()
# Thực hiện cùng thao tác băm khi email không tồn tại để giảm chênh lệch thời gian.
dummy_hash = password_hasher.hash("not-a-real-user-password")


def register_user(db: Session, request: RegisterRequest) -> User:
    user = User(email=request.email, ho_ten=request.ho_ten,
                mat_khau_bam=password_hasher.hash(request.mat_khau))
    try:
        user_entity.add_user(db, user)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if getattr(exc.orig, "sqlstate", None) == "23505" and getattr(
            getattr(exc.orig, "diag", None), "constraint_name", None
        ) == "Users_Email_key":
            raise AppError("EMAIL_DA_TON_TAI") from None
        raise
    db.refresh(user)
    return user


def issue_tokens(db: Session, user: User) -> AuthResponse:
    if settings.JWT_SECRET_KEY is None:
        raise AppError(500)
    key = settings.JWT_SECRET_KEY.get_secret_value()
    now = datetime.now(timezone.utc).replace(microsecond=0)
    expires = now + timedelta(minutes=30)
    refresh_exp = now + timedelta(days=30)
    jti = secrets.token_urlsafe(32)
    token = jwt.encode({"sub": str(user.ma_nd), "exp": int(expires.timestamp()),
                        "token_type": "access"}, key, algorithm="HS256")
    refresh = jwt.encode({"sub": str(user.ma_nd), "exp": int(refresh_exp.timestamp()),
                          "token_type": "refresh", "jti": jti}, key, algorithm="HS256")
    with lock:
        refresh_sessions[sha256(jti.encode()).hexdigest()] = user.ma_nd
    return AuthResponse(access_token=token, refresh_token=refresh, het_han_luc=expires,
                        nguoi_dung=UserDto.model_validate(user))


def login(db: Session, request: LoginRequest) -> AuthResponse:
    user = user_entity.find_by_email(db, request.email)
    try:
        verified = password_hasher.verify(user.mat_khau_bam if user else dummy_hash, request.mat_khau)
    except (VerificationError, InvalidHashError):
        verified = False
    if not user or not verified:
        raise AppError(401)
    response = issue_tokens(db, user)
    return response


def refresh_tokens(db: Session, token: str) -> AuthResponse:
    if settings.JWT_SECRET_KEY is None:
        raise AppError(401)
    try:
        claims = jwt.decode(token, settings.JWT_SECRET_KEY.get_secret_value(), algorithms=["HS256"],
                            options={"require": ["sub", "exp", "token_type", "jti"]})
        sub, jti = claims["sub"], claims["jti"]
        if (claims["token_type"] != "refresh" or type(claims["exp"]) is not int
                or not isinstance(sub, str) or not sub.isascii() or not sub.isdecimal()
                or sub.startswith("0") or len(sub) > 19 or int(sub) > 9223372036854775807
                or not isinstance(jti, str) or len(jti) > 128 or not jti.isascii()):
            raise AppError(401)
        token_hash = sha256(jti.encode()).hexdigest()
    except (jwt.InvalidTokenError, ValueError, TypeError, OverflowError):
        raise AppError(401) from None
    with lock:
        owner = refresh_sessions.get(token_hash)
        if owner != int(sub):
            raise AppError(401)
        user = user_entity.get_user(db, owner)
        if user is None:
            del refresh_sessions[token_hash]
            raise AppError(401)
        response = issue_tokens(db, user)
        del refresh_sessions[token_hash]
        return response


def update_profile(db: Session, user_id: int, request):
    user = user_entity.get_user(db, user_id)
    if request.mat_khau_cu is not None:
        try:
            valid = password_hasher.verify(user.mat_khau_bam, request.mat_khau_cu)
        except (VerificationError, InvalidHashError):
            valid = False
        if not valid:
            raise AppError(400)
        user.mat_khau_bam = password_hasher.hash(request.mat_khau_moi)
    if request.ho_ten is not None:
        user.ho_ten = request.ho_ten
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise
    if request.mat_khau_cu is not None:
        revoke_user(user_id)
    db.refresh(user)
    return user
