from pathlib import Path

from pydantic import AnyHttpUrl, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[3] / ".env",
        env_file_encoding="utf-8-sig",
        extra="ignore",
        hide_input_in_errors=True,
    )
    DATABASE_URL: SecretStr
    JWT_SECRET_KEY: SecretStr | None = None
    GOOGLE_CLIENT_ID: str | None = None
    GOOGLE_CLIENT_SECRET: SecretStr | None = None
    GOOGLE_FRONTEND_ORIGIN: str = "http://localhost:5173"
    GOOGLE_REDIRECT_URI: str | None = None
    GOOGLE_TOKEN_ENCRYPTION_KEY: SecretStr | None = None
    API_PREFIX: str = "/api"
    CORS_ORIGINS: list[str] = ["http://localhost:5173"]
    GOOGLE_SYNC_ENABLED: bool = False
    GOOGLE_SERVICE_ACCOUNT_FILE: str | None = None
    GOOGLE_CALENDAR_DEFAULT_TZ: str = "Asia/Ho_Chi_Minh"

    @field_validator("GOOGLE_FRONTEND_ORIGIN")
    @classmethod
    def validate_google_origin(cls, value: str) -> str:
        url = AnyHttpUrl(value)
        if (url.username or url.password or url.query is not None or url.fragment is not None or url.path != "/"
                or (url.scheme != "https" and url.host not in ("localhost", "127.0.0.1", "[::1]"))):
            raise ValueError("Cần origin HTTPS của Astral hoặc HTTP trên localhost")
        return str(url).rstrip("/")

    @field_validator("JWT_SECRET_KEY")
    @classmethod
    def validate_jwt_secret(cls, value: SecretStr | None) -> SecretStr | None:
        if value is not None and len(value.get_secret_value().encode("utf-8")) < 32:
            raise ValueError("JWT_SECRET_KEY phải có ít nhất 32 byte")
        return value

    @field_validator("DATABASE_URL")
    @classmethod
    def validate_url(cls, value: SecretStr) -> SecretStr:
        try:
            url = make_url(value.get_secret_value())
        except (ValueError, ArgumentError):
            raise ValueError("DATABASE_URL không hợp lệ") from None
        if url.port is not None and not 1 <= url.port <= 65535:
            raise ValueError("Cổng của DATABASE_URL phải từ 1 đến 65535")
        if url.drivername != "postgresql+psycopg" or not url.database or url.password == "CHANGE_ME":
            raise ValueError("Cần URL postgresql+psycopg và tên database đã cấu hình")
        return value


settings = Settings()