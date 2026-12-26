"""Kiểm thử HTTP với PostgreSQL; dữ liệu thử được rollback."""
from uuid import uuid4
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from cryptography.fernet import Fernet
from pydantic import SecretStr
from sqlalchemy.orm import Session

from app.core.database import engine, get_db
from app.main import create_app
from app.models.user import User
from app.core.config import settings
from app.services.task.google_oauth import personal_calendar
from app.services.utility.errors import AppError


@pytest.fixture
def auth_client(trial_jwt):
    assert engine.url.database.endswith("_acceptance")
    api = create_app()
    with engine.connect() as connection:
        transaction = connection.begin()
        try:
            with Session(connection, join_transaction_mode="create_savepoint") as session:
                api.dependency_overrides[get_db] = lambda: session
                with TestClient(api) as client:
                    yield client, session
        finally:
            transaction.rollback()


def test_register_login_and_me(auth_client):
    client, session = auth_client
    email = f"{uuid4().hex}@test.example"
    registered = client.post('/api/auth/register', json={
        'email': email.upper(), 'hoTen': ' Người dùng ', 'matKhau': 'test-password-123',
    })
    assert registered.status_code == 201
    user = registered.json()
    assert user['email'] == email and user['hoTen'] == 'Người dùng'
    assert 'matKhauBam' not in user and 'refreshToken' not in user
    saved = session.get(User, user['maND'])
    assert saved.mat_khau_bam.startswith('$argon2id$')
    assert saved.mat_khau_bam != 'test-password-123'
    duplicate = client.post('/api/auth/register', json={
        'email': email, 'hoTen': 'Khác', 'matKhau': 'test-password-123',
    })
    assert duplicate.status_code == 409
    assert duplicate.json()['maLoi'] == 'EMAIL_DA_TON_TAI'
    for bad_email, bad_password in [(email, 'wrong-password'), (f'{uuid4().hex}@test.example', 'wrong-password')]:
        response = client.post('/api/auth/login', json={'email': bad_email, 'matKhau': bad_password})
        assert response.status_code == 401
    login = client.post('/api/auth/login', json={'email': email, 'matKhau': 'test-password-123'})
    assert login.status_code == 200
    result = login.json()
    assert result['tokenType'] == 'bearer' and result['hetHanLuc']
    me = client.get('/api/users/me', headers={'Authorization': f"Bearer {result['accessToken']}"})
    assert me.status_code == 200 and me.json()['maND'] == user['maND']
    assert client.get('/api/users/me').status_code == 401
    refreshed = client.post('/api/auth/refresh', json={'refreshToken': result['refreshToken']})
    assert refreshed.status_code == 200
    replacement = refreshed.json()
    assert replacement['refreshToken'] != result['refreshToken']
    assert client.post('/api/auth/refresh', json={'refreshToken': result['refreshToken']}).status_code == 401
    assert client.post('/api/auth/refresh', json={'refreshToken': result['accessToken']}).status_code == 401
    assert client.get('/api/users/me', headers={'Authorization': f"Bearer {replacement['accessToken']}"}).status_code == 200
    assert client.get('/api/users/me', headers={'Authorization': f"Bearer {replacement['refreshToken']}"}).status_code == 401
    headers = {'Authorization': f"Bearer {replacement['accessToken']}"}
    assert client.put('/api/users/me', headers=headers, json={}).status_code == 400
    assert client.put('/api/users/me', headers=headers, json={'hoTen': 'Mới', 'matKhauCu': 'bad', 'matKhauMoi': 'new-password'}).status_code == 400
    updated = client.put('/api/users/me', headers=headers, json={'hoTen': 'Mới',
        'matKhauCu': 'test-password-123', 'matKhauMoi': 'new-password'})
    assert updated.status_code == 200 and updated.json()['hoTen'] == 'Mới'
    assert client.post('/api/auth/refresh', json={'refreshToken': replacement['refreshToken']}).status_code == 401
    assert client.post('/api/auth/login', json={'email': email, 'matKhau': 'new-password'}).status_code == 200


def test_registration_rejects_invalid_input(auth_client):
    client, _ = auth_client
    result = client.post('/api/auth/register', json={
        'email': 'not-an-email', 'hoTen': 'A', 'matKhau': 'short',
    })
    assert result.status_code == 400


@pytest.mark.parametrize('direct', [False, True], ids=['frontend-post', 'backend-callback'])
def test_google_link_uses_one_time_state_and_encrypts_token(auth_client, monkeypatch, direct):
    client, db = auth_client
    key = Fernet.generate_key()
    monkeypatch.setattr(settings, 'GOOGLE_CLIENT_ID', 'test-client')
    monkeypatch.setattr(settings, 'GOOGLE_CLIENT_SECRET', SecretStr('test-secret'))
    redirect = ('http://127.0.0.1:8001/api/auth/google/callback' if direct
                else 'http://localhost:5173/auth/google/callback')
    monkeypatch.setattr(settings, 'GOOGLE_REDIRECT_URI', redirect)
    monkeypatch.setattr(settings, 'GOOGLE_SYNC_ENABLED', True)
    monkeypatch.setattr(settings, 'GOOGLE_TOKEN_ENCRYPTION_KEY', SecretStr(key.decode()))

    class Response:
        def __init__(self, data): self.data = data
        status_code = 200
        def raise_for_status(self): pass
        def json(self): return self.data

    class MockGoogle:
        def __init__(self, **kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def post(self, url, data):
            assert url == 'https://oauth2.googleapis.com/token' and data['code_verifier']
            return Response({'access_token': 'google-access', 'refresh_token': 'google-refresh',
                             'scope': 'openid email https://www.googleapis.com/auth/calendar'})
        def get(self, url, headers):
            if url == 'https://openidconnect.googleapis.com/v1/userinfo':
                return Response({'sub': 'google-id', 'email': 'google@example.com', 'email_verified': True})
            assert url == 'https://www.googleapis.com/calendar/v3/calendars/primary'
            return Response({'id': 'primary-calendar@example.com'})

    monkeypatch.setattr('app.services.task.google_oauth.httpx.Client', MockGoogle)
    email = f'{uuid4().hex}@test.example'
    user = client.post('/api/auth/register', json={
        'email': email, 'hoTen': 'Test', 'matKhau': 'password-123'}).json()
    access = client.post('/api/auth/login', json={'email': email, 'matKhau': 'password-123'}).json()['accessToken']
    headers = {'Authorization': 'Bearer ' + access}
    url = client.get('/api/auth/google/link', headers=headers)
    assert url.status_code == 200 and 'code_challenge_method=S256' in url.json()['url']
    payload = {'authorizationCode': 'fake-code', 'redirectUri': settings.GOOGLE_REDIRECT_URI,
               'state': url.json()['state']}
    assert client.post('/api/auth/google/link', headers=headers,
                       json={**payload, 'state': 'invalid'}).status_code == 400
    if direct:
        assert client.post('/api/auth/google/link', headers=headers, json=payload).status_code == 400

    def callback_request():
        return client.get('/api/auth/google/callback', follow_redirects=False,
                          params={'code': 'fake-code', 'state': payload['state']})

    callback = callback_request()
    if direct:
        assert callback.status_code == 303
        destination = settings.GOOGLE_FRONTEND_ORIGIN + '/oauth/google/complete'
        assert callback.headers['location'] == destination + '#result=linked&state=' + payload['state']
        assert callback.headers['referrer-policy'] == 'no-referrer'
        replay = callback_request()
        assert replay.headers['location'] == destination + '#result=invalid'
        assert callback.headers['cache-control'] == 'no-store'
    else:
        assert callback.status_code == 400
        linked = client.post('/api/auth/google/link', headers=headers, json=payload)
        assert linked.status_code == 200 and linked.json()['daLienKetGoogle'] is True
        assert 'google-refresh' not in linked.text and 'refreshToken' not in linked.json()
    assert client.get('/api/users/me', headers=headers).json()['daLienKetGoogle'] is True
    saved = db.get(User, user['maND'])
    assert saved.ma_lich_google == 'primary-calendar@example.com'
    assert saved.refresh_token != 'google-refresh'
    assert Fernet(key).decrypt(saved.refresh_token.encode()) == b'google-refresh'
    build = MagicMock()
    monkeypatch.setattr('app.services.utility.google_calendar_adapter.build', build)
    calendar_id, adapter = personal_calendar(db, user['maND'])
    build.assert_not_called()
    adapter.get_event(calendar_id, 'sample')
    assert build.call_args.kwargs['credentials'].refresh_token == 'google-refresh'
    build.return_value.events.return_value.get.assert_called_once_with(
        calendarId='primary-calendar@example.com', eventId='sample')
    assert client.post('/api/auth/google/link', headers=headers, json=payload).status_code == 400
    assert client.delete('/api/auth/google/link', headers=headers).status_code == 204
    assert client.get('/api/users/me', headers=headers).json()['daLienKetGoogle'] is False
    with pytest.raises(AppError) as exc:
        personal_calendar(db, user['maND'])
    assert exc.value.status == 409


@pytest.mark.parametrize(('params', 'result'), [
    ({'error': 'access_denied'}, 'denied'),
    ({'error': 'other', 'code': 'ignored'}, 'failed'),
    ({}, 'failed'),
    ({'code': 'bad-code'}, 'failed'),
])
def test_google_redirect_failure_consumes_state(auth_client, monkeypatch, params, result):
    from app.services.task import google_oauth

    client, db = auth_client
    monkeypatch.setattr(settings, 'GOOGLE_CLIENT_ID', 'test')
    monkeypatch.setattr(settings, 'GOOGLE_CLIENT_SECRET', SecretStr('test'))
    monkeypatch.setattr(settings, 'GOOGLE_TOKEN_ENCRYPTION_KEY', SecretStr(Fernet.generate_key().decode()))
    monkeypatch.setattr(settings, 'GOOGLE_REDIRECT_URI', 'http://localhost:8000/api/auth/google/callback')
    state = google_oauth.authorization_url(db, 12).state
    mock = MagicMock()
    mock.return_value.__enter__.return_value.post.side_effect = google_oauth.httpx.TimeoutException('timeout')
    monkeypatch.setattr(google_oauth.httpx, 'Client', mock)
    response = client.get('/api/auth/google/callback', follow_redirects=False,
                          params={**params, 'state': state, 'next': 'https://example.org/'})
    assert response.status_code == 303
    assert response.headers['location'] == (
        settings.GOOGLE_FRONTEND_ORIGIN + '/oauth/google/complete#result=' + result + '&state=' + state)
    assert google_oauth.pending_user(state) is None
    assert mock.call_count == int(params.get('code') == 'bad-code')
