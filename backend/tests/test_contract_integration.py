"""Hợp đồng của 17 thao tác đã triển khai theo mục 2.3.2."""
from app.main import create_app

ROUTES = {
    '/auth/register': {'post': 201},
    '/auth/login': {'post': 200},
    '/auth/refresh': {'post': 200},
    '/auth/google/link': {'get': 200, 'post': 200, 'delete': 204},
    '/users/me': {'get': 200, 'put': 200},
    '/events': {'post': 201, 'get': 200},
    '/events/{maSuKien}': {'get': 200, 'put': 200, 'delete': 204},
    '/notes': {'post': 201, 'get': 200},
    '/notes/{maGhiChu}': {'put': 200, 'delete': 204},
}


def test_17_operations_and_public_routes():
    spec = create_app().openapi()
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
            if '{' in route:
                assert parameters == [route.split('{')[1][:-1]]
    assert len(ids) == 17
    assert public == {('post', '/auth/' + name) for name in ('login', 'register', 'refresh')}


def test_update_requires_title_and_one_complete_interval():
    schemas = create_app().openapi()['components']['schemas']
    assert 'hoTen' in schemas['UpdateProfileRequest']['required']
    schema = schemas['UpdateEventRequest']
    assert 'tieuDe' in schema['required']
    assert 'maNhom' not in schema['properties']
    assert {tuple(o['required']) for o in schema['oneOf']} == {
        ('ngayBatDau', 'ngayKetThuc'), ('gioBatDau', 'gioKetThuc')}
