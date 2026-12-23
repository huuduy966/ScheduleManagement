from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.database import engine, get_db
from app.main import create_app


@pytest.fixture
def client():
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
    assert client.post('/api/v1/users', json={
        'email': email, 'full_name': 'Kiểm thử', 'password': 'password-123'}).status_code == 201
    result = client.post('/api/v1/auth/login', json={'email': email, 'password': 'password-123'})
    assert result.status_code == 200
    return {'Authorization': 'Bearer ' + result.json()['access_token']}


def test_personal_crud_and_ownership(client):
    owner, other = login_user(client), login_user(client)
    event = {'title': 'Họp', 'start_date': '2026-12-23', 'end_date': '2026-12-23'}
    created = client.post('/api/v1/events', headers=owner, json=event)
    assert created.status_code == 201, created.text
    eid = created.json()['event_id']
    assert client.get(f'/api/v1/events/{eid}', headers=other).status_code == 403
    assert client.put(f'/api/v1/events/{eid}', headers=other, json=event).status_code == 403
    assert client.post('/api/v1/notes', headers=other, json={'event_id': eid, 'content': 'X'}).status_code == 403
    assert client.post('/api/v1/events', headers=owner, json={**event, 'group_id': 1}).status_code == 422
    assert client.put(f'/api/v1/events/{eid}', headers=owner, json={'title': 'Mới'}).json()['title'] == 'Mới'
    note = client.post('/api/v1/notes', headers=owner, json={'event_id': eid, 'content': 'Ghi chú'})
    assert note.status_code == 201
    nid = note.json()['note_id']
    assert client.put(f'/api/v1/notes/{nid}', headers=other, json={'content':'x'}).status_code == 403
    assert client.put(f'/api/v1/notes/{nid}', headers=owner, json={'content': 'Mới'}).json()['content'] == 'Mới'
    assert len(client.get('/api/v1/events', headers=owner, params={'from': '2026-12-22T00:00:00+07:00', 'to': '2026-12-25T00:00:00+07:00'}).json()) == 1
    assert len(client.get('/api/v1/notes', headers=owner).json()) == 1
    assert client.delete(f'/api/v1/events/{eid}', headers=owner).status_code == 204
    assert client.get(f'/api/v1/events/{eid}', headers=owner).status_code == 404
    assert client.put(f'/api/v1/notes/{nid}', headers=owner, json={'content':'x'}).status_code == 404
    assert client.get('/api/v1/notes', headers=owner).json() == []
    standalone = client.post('/api/v1/notes', headers=owner, json={'content': 'Riêng'}).json()
    assert client.delete(f"/api/v1/notes/{standalone['note_id']}", headers=owner).status_code == 204
    assert client.get('/api/v1/events').status_code == 401


def test_interval_boundaries_and_partial_updates(client):
    headers = login_user(client)
    all_day = client.post('/api/v1/events', headers=headers, json={
        'title': 'Ngày', 'start_date': '2026-12-23', 'end_date': '2026-12-23',
        'time_zone': 'Asia/Ho_Chi_Minh'})
    assert all_day.status_code == 201
    event_id = all_day.json()['event_id']
    def events(start, end):
        return client.get('/api/v1/events', headers=headers, params={'from': start, 'to': end})
    assert events('2026-12-22T17:00:00Z', '2026-12-23T17:00:00Z').json()[0]['event_id'] == event_id
    assert events('2026-12-23T17:00:00Z', '2026-12-24T17:00:00Z').json() == []
    assert events('2026-12-21T17:00:00Z', '2026-12-22T17:00:00Z').json() == []
    assert client.get('/api/v1/events', headers=headers).status_code == 422
    assert events('2026-12-23T00:00:00Z', '2026-12-23T00:00:00Z').status_code == 422
    assert client.put(f'/api/v1/events/{event_id}', headers=headers, json={'start_date': '2026-12-24'}).status_code == 422
    assert client.put(f'/api/v1/events/{event_id}', headers=headers, json={'view_mode': 'group'}).status_code == 422
    updated = client.put(f'/api/v1/events/{event_id}', headers=headers, json={
        'start_time': '2026-12-24T09:00:00+07:00', 'end_time': '2026-12-24T10:00:00+07:00'})
    assert updated.status_code == 200 and updated.json()['start_date'] is None
    assert events('2026-12-24T02:59:00Z', '2026-12-24T03:00:00Z').json()[0]['event_id'] == event_id
    assert events('2026-12-24T03:00:00Z', '2026-12-24T04:00:00Z').json() == []


def test_openapi_contract(client):
    spec = client.get('/openapi.json').json()
    for path, method in [('/api/v1/events','post'), ('/api/v1/events','get'),
                         ('/api/v1/events/{event_id}','put'), ('/api/v1/notes','post')]:
        assert spec['paths'][path][method]['x-task-service']
        assert spec['paths'][path][method]['x-use-case']
    props = spec['components']['schemas']['EventResponse']['properties']
    assert props['title']['x-erd-column'] == 'ScheduleEvents.TieuDe'
    assert 'tieuDe' not in props
