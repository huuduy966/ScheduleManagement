"""Kiểm tra cache xác thực độc lập với PostgreSQL và Google thật."""
from datetime import datetime, timezone
from hashlib import sha256
from types import SimpleNamespace
from unittest.mock import MagicMock
from urllib.parse import parse_qs, urlparse

import pytest
from cachetools import TTLCache
from cryptography.fernet import Fernet
from pydantic import SecretStr
from app.core.config import settings
from app.schemas.auth import LinkGoogleRequest
from app.services.task import auth, google_oauth
from app.services.utility import temporary_store
from app.services.utility.errors import AppError


def test_distinct_oauth_clients_and_no_service_account_fallback(monkeypatch):
    monkeypatch.setattr(settings, 'GOOGLE_SYNC_ENABLED', True)
    monkeypatch.setattr(settings, 'GOOGLE_SERVICE_ACCOUNT_FILE', 'unused.json')
    build = MagicMock()
    monkeypatch.setattr('app.services.utility.google_calendar_adapter.build', build)
    db = MagicMock()
    cipher = google_oauth.config()
    for n in ('1', '2'):
        db.get.return_value = SimpleNamespace(
            ma_tk_google=n, ma_lich_google='cal-' + n,
            refresh_token=cipher.encrypt(('token-' + n).encode()).decode())
        calendar_id, adapter = google_oauth.personal_calendar(db, int(n))
        adapter.get_event(calendar_id, 'sample')
        assert calendar_id == 'cal-' + n
        assert build.call_args.kwargs['credentials'].refresh_token == 'token-' + n
    db.get.return_value.refresh_token = 'invalid'
    with pytest.raises(AppError) as broken:
        google_oauth.personal_calendar(db, 2)
    assert broken.value.code == 'LOI_GOOGLE'
    monkeypatch.setattr(settings, 'GOOGLE_SYNC_ENABLED', False)
    with pytest.raises(AppError) as disabled:
        google_oauth.personal_calendar(db, 2)
    assert disabled.value.code == 'LOI_GOOGLE'
    assert build.call_count == 2


@pytest.fixture(autouse=True)
def setup(monkeypatch):
    temporary_store.refresh_sessions.clear()
    temporary_store.oauth_states.clear()
    monkeypatch.setattr(settings, 'JWT_SECRET_KEY', SecretStr('test-secret-key-with-at-least-32-bytes'))
    monkeypatch.setattr(settings, 'GOOGLE_CLIENT_ID', 'client')
    monkeypatch.setattr(settings, 'GOOGLE_CLIENT_SECRET', SecretStr('secret'))
    monkeypatch.setattr(settings, 'GOOGLE_REDIRECT_URI', 'http://127.0.0.1:8001/api/auth/google/callback')
    monkeypatch.setattr(settings, 'GOOGLE_TOKEN_ENCRYPTION_KEY', SecretStr(Fernet.generate_key().decode()))
    yield
    temporary_store.refresh_sessions.clear()
    temporary_store.oauth_states.clear()


def user():
    return SimpleNamespace(ma_nd=12, email='u@example.com', ho_ten='User', email_google=None,
        da_lien_ket_google=False, ngay_tao=datetime.now(timezone.utc))


def test_refresh_is_single_use_and_can_be_revoked(monkeypatch):
    person = user()
    monkeypatch.setattr(auth.user_entity, 'get_user', lambda db, user_id: person)
    first = auth.issue_tokens(None, person)
    second = auth.refresh_tokens(None, first.refresh_token)
    assert first.refresh_token != second.refresh_token
    with pytest.raises(AppError) as error:
        auth.refresh_tokens(None, first.refresh_token)
    assert error.value.status == 401
    temporary_store.revoke_user(person.ma_nd)
    with pytest.raises(AppError):
        auth.refresh_tokens(None, second.refresh_token)


def test_google_state_pkce_one_use_and_callback_lookup(monkeypatch):
    result = google_oauth.authorization_url(None, 12)
    params = parse_qs(urlparse(result.url).query)
    assert params['code_challenge_method'] == ['S256']
    assert params['state'] == [result.state]
    assert google_oauth.pending_user(result.state) == 12
    assert google_oauth.pending_user('invalid') is None
    request = LinkGoogleRequest(authorization_code='code', redirect_uri=settings.GOOGLE_REDIRECT_URI, state=result.state)
    with pytest.raises(AppError) as wrong_user:
        google_oauth.link_google(None, 13, request)
    assert wrong_user.value.status == 400
    assert google_oauth.pending_user(result.state) == 12
    class FakeClient:
        def __init__(self, **kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def post(self, url, data):
            import base64
            challenge = base64.urlsafe_b64encode(sha256(data['code_verifier'].encode()).digest()).rstrip(b'=').decode()
            assert challenge == params['code_challenge'][0]
            raise google_oauth.httpx.ConnectError('test')
    monkeypatch.setattr(google_oauth.httpx, 'Client', FakeClient)
    with pytest.raises(AppError) as failed:
        google_oauth.link_google(None, 12, request)
    assert failed.value.status == 502
    assert google_oauth.pending_user(result.state) is None
    with pytest.raises(AppError) as reused:
        google_oauth.link_google(None, 12, request)
    assert reused.value.status == 400


def test_ttl_expires(monkeypatch):
    clock = [0]
    cache = TTLCache(maxsize=10, ttl=600, timer=lambda: clock[0])
    monkeypatch.setattr(google_oauth, 'oauth_states', cache)
    state = google_oauth.authorization_url(None, 12).state
    assert google_oauth.pending_user(state) == 12
    clock[0] = 600
    assert google_oauth.pending_user(state) is None


def test_google_success_encrypts_token(monkeypatch):
    from unittest.mock import Mock
    account = SimpleNamespace(ma_tk_google=None, email_google=None, ma_lich_google=None, refresh_token=None)
    monkeypatch.setattr(google_oauth.user_entity, 'get_user', lambda db, user_id: account)
    class Reply:
        status_code = 200
        def __init__(self, body): self.body = body
        def json(self): return self.body
        def raise_for_status(self): pass
    class Client:
        def __init__(self, **kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def post(self, url, data):
            assert data['code_verifier']
            return Reply({'access_token': 'access', 'refresh_token': 'refresh',
                'scope': 'openid email https://www.googleapis.com/auth/calendar'})
        def get(self, url, headers):
            if 'userinfo' in url:
                return Reply({'sub': 'google-id', 'email': 'g@example.com', 'email_verified': True})
            return Reply({'id': 'calendar-id'})
    monkeypatch.setattr(google_oauth.httpx, 'Client', Client)
    result = google_oauth.authorization_url(None, 12)
    request = LinkGoogleRequest(authorization_code='code', redirect_uri=settings.GOOGLE_REDIRECT_URI, state=result.state)
    db = Mock()
    assert google_oauth.link_google(db, 12, request) is account
    assert account.ma_tk_google == 'google-id' and account.ma_lich_google == 'calendar-id'
    assert Fernet(settings.GOOGLE_TOKEN_ENCRYPTION_KEY.get_secret_value().encode()).decrypt(account.refresh_token.encode()) == b'refresh'
    db.commit.assert_called_once()
    assert google_oauth.pending_user(result.state) is None
