from secrets import token_urlsafe

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.core.config import settings
from app.main import create_app


@pytest.fixture
def trial_jwt(monkeypatch):
    """Kiểm thử đăng nhập dùng khóa tạm, độc lập với khóa trong .env của máy."""
    monkeypatch.setattr(settings, "JWT_SECRET_KEY", SecretStr(token_urlsafe(32)))


@pytest.fixture
def api():
    instance = create_app()
    try:
        yield instance
    finally:
        instance.dependency_overrides.clear()


@pytest.fixture
def client(api):
    with TestClient(api) as test_client:
        yield test_client
