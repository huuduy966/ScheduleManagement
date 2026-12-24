from datetime import datetime

from pydantic import Field

from app.schemas.base import Email, MatKhau, Schema, Ten
from app.schemas.user import UserDto


class RegisterRequest(Schema):
    email: Email
    ho_ten: Ten
    mat_khau: MatKhau


class LoginRequest(Schema):
    email: Email
    mat_khau: str = Field(max_length=100)


class RefreshTokenRequest(Schema):
    refresh_token: str


class AccessTokenResponse(Schema):
    access_token: str
    token_type: str = "bearer"
    het_han_luc: datetime
    nguoi_dung: UserDto


class AuthResponse(Schema):
    access_token: str
    refresh_token: str  # JWT của hệ thống, không phải token Google
    token_type: str = "bearer"
    het_han_luc: datetime
    nguoi_dung: UserDto


class GoogleAuthUrlDto(Schema):
    url: str
    state: str


class LinkGoogleRequest(Schema):
    authorization_code: str
    redirect_uri: str
    state: str
