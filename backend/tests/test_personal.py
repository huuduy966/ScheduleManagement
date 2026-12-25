from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.database import engine, get_db
from app.main import create_app


@pytest.fixture
def client(trial_jwt):
    assert engine.url.database.endswith('_acceptance')
    api = create_app()
    with engine.connect() as connection:
        tx = connection.begin()
        try:
            with Session(connection, join_transaction_mode='create_savepoint') as db:
                api.dependency_overrides[get_db] = lambda: db
                with TestClient(api) as client:
                    yield client
        finally:
            tx.rollback()


def login_user(client):
    email = f'{uuid4().hex}@test.example'
    assert client.post('/api/auth/register', json={
        'email': email, 'hoTen': 'Kiểm thử', 'matKhau': 'password-123'}).status_code == 201
    result = client.post('/api/auth/login', json={'email': email, 'matKhau': 'password-123'})
    assert result.status_code == 200
    return {'Authorization': 'Bearer ' + result.json()['accessToken']}


def test_personal_crud_and_ownership(client):
    owner, other = login_user(client), login_user(client)
    event = {'tieuDe': 'Họp', 'ngayBatDau': '2026-12-23', 'ngayKetThuc': '2026-12-23'}
    created = client.post('/api/events', headers=owner, json=event)
    assert created.status_code == 201, created.text
    eid = created.json()['maSuKien']
    assert client.get(f'/api/events/{eid}', headers=other).status_code == 403
    assert client.put(f'/api/events/{eid}', headers=other, json=event).status_code == 403
    assert client.post('/api/notes', headers=other, json={'maSuKien': eid, 'noiDung': 'X'}).status_code == 403
    assert client.post('/api/events', headers=owner, json={**event, 'maNhom': 99999999}).status_code == 404
    assert client.put(f'/api/events/{eid}', headers=owner, json={**event, 'tieuDe': 'Mới'}).json()['tieuDe'] == 'Mới'
    note = client.post('/api/notes', headers=owner, json={'maSuKien': eid, 'noiDung': 'Ghi chú'})
    assert note.status_code == 201
    nid = note.json()['maGhiChu']
    assert client.put(f'/api/notes/{nid}', headers=other, json={'noiDung':'x'}).status_code == 403
    assert client.put(f'/api/notes/{nid}', headers=owner, json={'noiDung': 'Mới'}).json()['noiDung'] == 'Mới'
    assert len(client.get('/api/events', headers=owner, params={'from': '2026-12-22T00:00:00+07:00', 'to': '2026-12-25T00:00:00+07:00'}).json()) == 1
    assert len(client.get('/api/notes', headers=owner).json()) == 1
    assert client.delete(f'/api/events/{eid}', headers=owner).status_code == 204
    assert client.get(f'/api/events/{eid}', headers=owner).status_code == 404
    assert client.put(f'/api/notes/{nid}', headers=owner, json={'noiDung':'x'}).status_code == 404
    assert client.get('/api/notes', headers=owner).json() == []
    standalone = client.post('/api/notes', headers=owner, json={'noiDung': 'Riêng'}).json()
    assert client.delete(f"/api/notes/{standalone['maGhiChu']}", headers=owner).status_code == 204
    assert client.get('/api/events').status_code == 401


def test_interval_boundaries_and_switch_to_timed_event(client):
    headers = login_user(client)
    all_day = client.post('/api/events', headers=headers, json={
        'tieuDe': 'Ngày', 'ngayBatDau': '2026-12-23', 'ngayKetThuc': '2026-12-23',
        'muiGio': 'Asia/Ho_Chi_Minh'})
    assert all_day.status_code == 201
    event_id = all_day.json()['maSuKien']
    def events(start, end):
        return client.get('/api/events', headers=headers, params={'from': start, 'to': end})
    assert events('2026-12-22T17:00:00Z', '2026-12-23T17:00:00Z').json()[0]['maSuKien'] == event_id
    assert events('2026-12-23T17:00:00Z', '2026-12-24T17:00:00Z').json() == []
    assert events('2026-12-21T17:00:00Z', '2026-12-22T17:00:00Z').json() == []
    assert client.get('/api/events', headers=headers).status_code == 400
    assert events('2026-12-23T00:00:00Z', '2026-12-23T00:00:00Z').status_code == 422
    assert client.put(f'/api/events/{event_id}', headers=headers, json={'ngayBatDau': '2026-12-24'}).status_code == 400
    assert client.put(f'/api/events/{event_id}', headers=headers, json={'cheDoXem': 'group'}).status_code == 400
    updated = client.put(f'/api/events/{event_id}', headers=headers, json={
        'tieuDe': 'Có giờ',
        'gioBatDau': '2026-12-24T09:00:00+07:00', 'gioKetThuc': '2026-12-24T10:00:00+07:00'})
    assert updated.status_code == 200 and updated.json()['ngayBatDau'] is None
    assert events('2026-12-24T02:59:00Z', '2026-12-24T03:00:00Z').json()[0]['maSuKien'] == event_id
    assert events('2026-12-24T03:00:00Z', '2026-12-24T04:00:00Z').json() == []


def test_put_preserves_timezone_and_query_range(client):
    headers = login_user(client)
    dates = {'ngayBatDau': '2026-12-31', 'ngayKetThuc': '2027-01-01'}
    event = dict(dates, tieuDe='Cũ', muiGio='America/New_York', moTa='Cần xóa')
    created = client.post('/api/events', headers=headers, json=event)
    assert created.status_code == 201
    path = '/api/events/' + str(created.json()['maSuKien'])
    period = {'from': '2027-01-01T20:00:00Z', 'to': '2027-01-01T21:00:00Z'}
    assert len(client.get('/api/events', headers=headers, params=period).json()) == 1
    for body in ({'tieuDe': 'Mới'}, dates, {'tieuDe': 'Mới', 'ngayBatDau': '2026-12-31'},
                 dict(event, maNhom=10)):
        rejected = client.put(path, headers=headers, json=body)
        assert rejected.status_code == 400
        assert rejected.headers['content-type'].startswith('application/problem+json')
    assert client.get(path, headers=headers).json() == created.json()
    changed = client.put(path, headers=headers, json=dict(dates, tieuDe='Mới', moTa=None))
    assert changed.status_code == 200
    assert changed.json()['muiGio'] == 'America/New_York'
    assert changed.json()['moTa'] is None
    assert client.get('/api/events', headers=headers, params=period).json() == [changed.json()]


def test_openapi_contract(client):
    spec = client.get('/openapi.json').json()
    for path, method in [('/api/events','post'), ('/api/events','get'),
                         ('/api/events/{maSuKien}','put'), ('/api/notes','post')]:
        assert spec['paths'][path][method]['x-task-service']
        assert spec['paths'][path][method]['x-use-case']
    props = spec['components']['schemas']['EventDto']['properties']
    assert 'tieuDe' in props and 'maSuKien' in props
