"""A09–A13. Router mẫu chỉ gắn vào app riêng trong pytest."""
from datetime import datetime, timezone

import pytest
from fastapi import APIRouter, Depends
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.dependencies import CurrentUser, get_current_user
from app.main import app
from app.schemas import CreateGroupRequest, GroupDto, GroupMemberDto
from app.services.utility.errors import AppError, error_responses

PATH = "/api/_test/groups/{maNhom}/members"
URL = PATH.format(maNhom=10)
PUBLIC = "/api/_test/preview"
ORIGIN = "http://localhost:5173"
SHARING = "/api/groups/10/sharing"
NOW = datetime(2026, 12, 25, tzinfo=timezone.utc)


def mount_sample(api):
    sample = APIRouter(prefix="/_test")

    @sample.post("/preview", response_model=GroupDto, responses=error_responses(400))
    def preview(data: CreateGroupRequest):
        return GroupDto(ma_nhom=10, ten_nhom=data.ten_nhom, ma_truong_nhom=101,
                        la_truong_nhom=True, mo_lich_chung=data.mo_lich_chung,
                        so_thanh_vien=2, ngay_tao=NOW, ngay_sua=NOW)

    @sample.get(
        "/groups/{maNhom}/members", tags=["Groups"], operation_id="sampleMembers",
        response_model=list[GroupMemberDto], responses=error_responses(400, 401, 403),
        openapi_extra={"x-task-service": ["TSK-08"], "x-use-case": ["UC08"]},
    )
    def members(maNhom: int, user: CurrentUser = Depends(get_current_user)):
        return [GroupMemberDto(ma_nd=user.user_id, ho_ten="Mẫu", email="demo@test.example",
                               la_truong_nhom=True, ngay_tham_gia=NOW)]

    @sample.get("/errors/{status}", include_in_schema=False)
    def simulate(status: int):
        if status == 500:
            raise RuntimeError("fixture")
        raise AppError("KHONG_PHAI_TRUONG_NHOM")

    api.include_router(sample, prefix=settings.API_PREFIX)


@pytest.fixture(autouse=True)
def sample_router(api):
    mount_sample(api)


def test_public_preview(client):
    response = client.post(PUBLIC, json={"tenNhom": "SOA", "moLichChung": True})
    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"maNhom", "tenNhom", "maTruongNhom", "laTruongNhom",
                         "moLichChung", "soThanhVien", "ngayTao", "ngaySua"}
    assert body["tenNhom"] == "SOA" and body["moLichChung"] is True
    assert body["maNhom"] == 10 and body["maTruongNhom"] == 101
    print(body)


def test_auth_override_is_scoped(api, client):
    for headers in [{}, {"Authorization": "Bearer arbitrary"}]:
        response = client.get(URL, headers=headers)
        assert response.status_code == 401
        assert response.headers["www-authenticate"] == "Bearer"
        assert response.json()["maLoi"] == "CHUA_XAC_THUC"
    try:
        api.dependency_overrides[get_current_user] = lambda: CurrentUser(user_id=101)
        result = client.get(URL)
        assert result.status_code == 200
        member, = result.json()
        assert set(member) == {"maND", "hoTen", "email", "laTruongNhom", "ngayThamGia"}
        assert member["maND"] == 101
        invalid = client.get(PATH.format(maNhom="abc"))
        assert invalid.status_code == 400
        assert invalid.json()["maLoi"] == "DU_LIEU_KHONG_HOP_LE"
        print(member, invalid.json())
    finally:
        api.dependency_overrides.pop(get_current_user, None)
    assert client.get(URL).status_code == 401


@pytest.mark.parametrize("method", ["GET", "POST", "PUT", "PATCH", "DELETE"])
def test_preflight(client, method):
    response = client.options(SHARING, headers={
        "Origin": ORIGIN, "Access-Control-Request-Method": method,
        "Access-Control-Request-Headers": "authorization,content-type",
    })
    assert 200 <= response.status_code < 300
    assert response.headers["access-control-allow-origin"] == ORIGIN
    assert method in response.headers["access-control-allow-methods"]
    headers = response.headers["access-control-allow-headers"].lower()
    assert "authorization" in headers and "content-type" in headers


@pytest.mark.parametrize("status", [403, 500])
def test_error_cors(client, status):
    response = client.get(f"/api/_test/errors/{status}", headers={"Origin": ORIGIN})
    assert response.status_code == status
    assert response.headers["access-control-allow-origin"] == ORIGIN


def test_disallowed_origin(client):
    response = client.options(SHARING, headers={
        "Origin": "http://localhost:5999", "Access-Control-Request-Method": "PATCH",
        "Access-Control-Request-Headers": "authorization,content-type",
    })
    assert "access-control-allow-origin" not in response.headers


def test_openapi(client):
    spec = client.get("/openapi.json").json()
    op = spec["paths"][PATH]["get"]
    assert op["operationId"] == "sampleMembers" and op["tags"] == ["Groups"]
    assert op["x-task-service"] == ["TSK-08"] and op["x-use-case"] == ["UC08"]
    param, = op["parameters"]
    assert param["name"] == "maNhom" and param["in"] == "path"
    assert param["required"] and param["schema"]["type"] == "integer"
    assert op["security"] == [{"HTTPBearer": []}]
    assert spec["components"]["securitySchemes"]["HTTPBearer"]["scheme"] == "bearer"
    public = spec["paths"][PUBLIC]["post"]
    assert not public.get("security") and not spec.get("security")
    assert all("/api" not in server["url"] for server in spec.get("servers", []))
    schemas = spec["components"]["schemas"]
    request = public["requestBody"]["content"]["application/json"]["schema"]
    assert request["$ref"].endswith("/CreateGroupRequest")
    assert schemas["CreateGroupRequest"]["required"] == ["tenNhom"]
    assert schemas["CreateGroupRequest"]["properties"]["tenNhom"]["maxLength"] == 255
    response = public["responses"]["200"]["content"]["application/json"]["schema"]
    assert response["$ref"].endswith("/GroupDto")
    assert {"maNhom", "maTruongNhom", "moLichChung"} <= schemas["GroupDto"]["properties"].keys()
    items = op["responses"]["200"]["content"]["application/json"]["schema"]["items"]
    assert items["$ref"].endswith("/GroupMemberDto")
    assert "maND" in schemas["GroupMemberDto"]["required"]
    for operation, errors in ((op, ["400", "401", "403"]), (public, ["400"])):
        assert "422" not in operation["responses"]
        for status in errors:
            content = operation["responses"][status]["content"]
            assert set(content) == {"application/problem+json"}
            assert content["application/problem+json"]["schema"]["$ref"] == "#/components/schemas/ProblemDetails"
    assert "maLoi" in schemas["ProblemDetails"]["required"]


def test_implicit_validation_response(api, client):
    @api.get("/_test/number/{value}")
    def number(value: int):
        return value

    path = "/_test/number/{value}"
    responses = client.get("/openapi.json").json()["paths"][path]["get"]["responses"]
    assert "422" not in responses
    assert "application/problem+json" in responses["400"]["content"]
    assert client.get("/_test/number/abc").status_code == 400


def test_no_sample_in_real_app():
    with TestClient(app) as live:
        assert live.get(URL).status_code == live.post(PUBLIC).status_code == 404
        assert not app.dependency_overrides
        assert not any("_test" in path for path in live.get("/openapi.json").json()["paths"])
