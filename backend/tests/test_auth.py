"""Kiểm thử HTTP với PostgreSQL; dữ liệu thử được rollback."""
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from cryptography.fernet import Fernet
from pydantic import SecretStr
from sqlalchemy.orm import Session

from app.core.database import engine, get_db
from app.main import create_app
from app.models.user import User
from app.core.config import settings


@pytest.fixture
def auth_client():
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
    registered = client.post('/api/v1/users', json={
        'email': email.upper(), 'full_name': ' Người dùng ', 'password': 'test-password-123',
    })
    assert registered.status_code == 201
    user = registered.json()
    assert user['email'] == email and user['full_name'] == 'Người dùng'
    assert 'matKhauBam' not in user and 'refresh_token' not in user
    saved = session.get(User, user['user_id'])
    assert saved.mat_khau_bam.startswith('$argon2id$')
    assert saved.mat_khau_bam != 'test-password-123'
    duplicate = client.post('/api/v1/users', json={
        'email': email, 'full_name': 'Khác', 'password': 'test-password-123',
    })
    assert duplicate.status_code == 409
    for bad_email, bad_password in [(email, 'wrong-password'), (f'{uuid4().hex}@test.example', 'wrong-password')]:
        response = client.post('/api/v1/auth/login', json={'email': bad_email, 'password': bad_password})
        assert response.status_code == 401
    login = client.post('/api/v1/auth/login', json={'email': email, 'password': 'test-password-123'})
    assert login.status_code == 200
    result = login.json()
    assert result['token_type'] == 'bearer' and result['expires_in'] == 1800
    me = client.get('/api/v1/users/me', headers={'Authorization': f"Bearer {result['access_token']}"})
    assert me.status_code == 200 and me.json()['user_id'] == user['user_id']
    assert client.get('/api/v1/users/me').status_code == 401
    refreshed = client.post('/api/v1/auth/refresh', json={'refresh_token': result['refresh_token']})
    assert refreshed.status_code == 200
    replacement = refreshed.json()
    assert replacement['refresh_token'] != result['refresh_token']
    assert client.post('/api/v1/auth/refresh', json={'refresh_token': result['refresh_token']}).status_code == 401
    assert client.post('/api/v1/auth/refresh', json={'refresh_token': result['access_token']}).status_code == 401
    assert client.get('/api/v1/users/me', headers={'Authorization': f"Bearer {replacement['access_token']}"}).status_code == 200
    assert client.get('/api/v1/users/me', headers={'Authorization': f"Bearer {replacement['refresh_token']}"}).status_code == 401
    headers = {'Authorization': f"Bearer {replacement['access_token']}"}
    assert client.put('/api/v1/users/me', headers=headers, json={}).status_code == 422
    assert client.put('/api/v1/users/me', headers=headers, json={'old_password': 'bad', 'new_password': 'new-password'}).status_code == 400
    updated = client.put('/api/v1/users/me', headers=headers, json={'full_name': 'Mới',
        'old_password': 'test-password-123', 'new_password': 'new-password'})
    assert updated.status_code == 200 and updated.json()['full_name'] == 'Mới'
    assert client.post('/api/v1/auth/refresh', json={'refresh_token': replacement['refresh_token']}).status_code == 401
    assert client.post('/api/v1/auth/login', json={'email': email, 'password': 'new-password'}).status_code == 200


def test_registration_rejects_invalid_input(auth_client):
    client, _ = auth_client
    result = client.post('/api/v1/users', json={
        'email': 'not-an-email', 'full_name': 'A', 'password': 'short',
    })
    assert result.status_code == 422


def test_google_link_uses_one_time_state_and_encrypts_token(auth_client, monkeypatch):
    client, db = auth_client
    key = Fernet.generate_key()
    monkeypatch.setattr(settings, 'GOOGLE_CLIENT_ID', 'test-client')
    monkeypatch.setattr(settings, 'GOOGLE_CLIENT_SECRET', SecretStr('test-secret'))
    monkeypatch.setattr(settings, 'GOOGLE_REDIRECT_URI', 'http://127.0.0.1:8001/api/v1/auth/google/callback')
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
    user = client.post('/api/v1/users', json={
        'email': email, 'full_name': 'Test', 'password': 'password-123'}).json()
    access = client.post('/api/v1/auth/login', json={'email': email, 'password': 'password-123'}).json()['access_token']
    headers = {'Authorization': 'Bearer ' + access}
    url = client.get('/api/v1/auth/google', headers=headers)
    assert url.status_code == 200 and 'code_challenge_method=S256' in url.json()['authorization_url']
    payload = {'code': 'fake-code', 'redirect_uri': settings.GOOGLE_REDIRECT_URI,
               'state': url.json()['state']}
    assert client.post('/api/v1/auth/google', headers=headers,
                       json={**payload, 'state': 'invalid'}).status_code == 400
    linked = client.get('/api/v1/auth/google/callback', params={'code': 'fake-code', 'state': payload['state']})
    assert linked.status_code == 200 and linked.json()['status'] == 'linked'
    assert linked.headers['cache-control'] == 'no-store'
    assert client.get('/api/v1/users/me', headers=headers).json()['google_linked'] is True
    saved = db.get(User, user['user_id'])
    assert saved.ma_lich_google == 'primary-calendar@example.com'
    assert saved.refresh_token != 'google-refresh'
    assert Fernet(key).decrypt(saved.refresh_token.encode()) == b'google-refresh'
    assert client.post('/api/v1/auth/google', headers=headers, json=payload).status_code == 400
    assert client.delete('/api/v1/auth/google', headers=headers).status_code == 204
    assert client.get('/api/v1/users/me', headers=headers).json()['google_linked'] is False
