"""Hợp đồng của 26 thao tác (15 đường dẫn) đã triển khai theo mục 2.3.2 (chưa gồm API-16)."""
import re

from app.main import create_app

ROUTES = {
    '/auth/register': {'post': 201},
    '/auth/login': {'post': 200},
    '/auth/refresh': {'post': 200},
    '/auth/google/link': {'get': 200, 'post': 200, 'delete': 204},
    '/users/me': {'get': 200, 'put': 200},
    '/events': {'post': 201, 'get': 200},
    '/events/{maSuKien}': {'get': 200, 'put': 200, 'delete': 204},
    '/events/{maSuKien}/viewers': {'put': 200},
    '/notes': {'post': 201, 'get': 200},
    '/notes/{maGhiChu}': {'put': 200, 'delete': 204},
    '/groups': {'get': 200, 'post': 201},
    '/groups/{maNhom}': {'put': 200, 'delete': 204},
    '/groups/{maNhom}/sharing': {'patch': 200},
    '/groups/{maNhom}/members': {'get': 200, 'post': 201},
    '/groups/{maNhom}/members/{maND}': {'delete': 204},
}


def test_26_operations_and_public_routes():
    spec = create_app().openapi()
    assert '/api/sync/google' not in spec['paths']
    ids = set()
    public = set()
    for route, methods in ROUTES.items():
        path = spec['paths']['/api' + route]
        for method, status in methods.items():
            op = path[method]
            assert str(status) in op['responses']
            assert op['x-task-service'] and op['x-use-case']
            ids.add(op['operationId'])
            if not op.get('security'):
                public.add((method, route))
            else:
                scheme = next(iter(op['security'][0]))
                assert spec['components']['securitySchemes'][scheme]['scheme'] == 'bearer'
            parameters = [p['name'] for p in op.get('parameters', []) if p['in'] == 'path']
            expected_params = re.findall(r'\{([^}]+)\}', route)
            if expected_params:
                assert parameters == expected_params
    assert len(ids) == 26
    assert public == {('post', '/auth/' + name) for name in ('login', 'register', 'refresh')}
    assert spec['paths']['/api/events/{maSuKien}/viewers']['put']['tags'] == ['Groups']


def test_update_requires_title_and_one_complete_interval():
    schemas = create_app().openapi()['components']['schemas']
    assert 'hoTen' in schemas['UpdateProfileRequest']['required']
    schema = schemas['UpdateEventRequest']
    assert 'tieuDe' in schema['required']
    assert 'maNhom' not in schema['properties']
    assert {tuple(o['required']) for o in schema['oneOf']} == {
        ('ngayBatDau', 'ngayKetThuc'), ('gioBatDau', 'gioKetThuc')}
