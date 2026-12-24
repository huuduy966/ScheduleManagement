from datetime import datetime, timedelta, timezone

import jwt
import pytest
from fastapi import Depends
from fastapi.testclient import TestClient
from pydantic import SecretStr, ValidationError

from app.core.config import Settings, settings
from app.core.database import get_db
from app.core.dependencies import CurrentUser, get_current_user
from app.main import create_app
from app.models.user import User

KEY = "test-only-secret-key-with-at-least-32-bytes"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(settings, "JWT_SECRET_KEY", SecretStr(KEY))
    api = create_app()

    class FakeSession:
        def get(self, model, user_id):
            assert model is User
            return object() if user_id == 42 else None

    api.dependency_overrides[get_db] = lambda: FakeSession()

    @api.get("/protected")
    def protected(user: CurrentUser = Depends(get_current_user)):
        return {"user_id": user.user_id}

    with TestClient(api) as http:
        yield http


def token(**changes):
    claims = {"sub": "42", "exp": int((datetime.now(timezone.utc) + timedelta(minutes=5)).timestamp()),
              "token_type": "access"}
    claims.update(changes)
    return jwt.encode(claims, KEY, algorithm="HS256")


def test_valid_access_token(client):
    response = client.get("/protected", headers={"Authorization": f"Bearer {token()}"})
    assert response.status_code == 200
    assert response.json() == {"user_id": 42}


@pytest.mark.parametrize("value", [
    None, "malformed", token(sub="43"), token(sub="0"), token(sub="01"),
    token(sub="9223372036854775808"), token(sub=42), token(token_type="refresh"),
    token(exp=1), token(exp="9999999999"),
    jwt.encode({"sub": "42", "token_type": "access"}, KEY, algorithm="HS256"),
    jwt.encode({"sub": "42", "exp": 9999999999, "token_type": "access"},
               "a-different-key-with-at-least-32-bytes", algorithm="HS256"),
    jwt.encode({"sub": "42", "exp": 9999999999, "token_type": "access"}, KEY, algorithm="HS384"),
])
def test_invalid_tokens_return_401(client, value):
    headers = {"Authorization": f"Bearer {value}"} if value else {}
    response = client.get("/protected", headers=headers)
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    assert response.json()["maLoi"] == "CHUA_XAC_THUC"


def test_missing_key_fails_closed(client, monkeypatch):
    monkeypatch.setattr(settings, "JWT_SECRET_KEY", None)
    assert client.get("/protected", headers={"Authorization": f"Bearer {token()}"}).status_code == 401


def test_short_key_rejected():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, DATABASE_URL="postgresql+psycopg://localhost/test", JWT_SECRET_KEY="short")
