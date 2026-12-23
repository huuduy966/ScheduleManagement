"""A07–A08. Đi qua handler thật, kể cả khi có ngoại lệ ngoài dự kiến."""
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.services.utility.errors import AppError


@pytest.fixture
def http(api):
    @api.get("/denied")
    def denied():
        raise HTTPException(403, detail="PRIVATE")

    @api.get("/legacy/{status}")
    def legacy(status: int):
        raise AppError(status)

    @api.get("/fixture/{status}")
    def simulate(status: int):
        if status == 500:
            raise RuntimeError("SELECT secret FROM Users; Bearer PRIVATE")
        if status == 401:
            raise HTTPException(401, detail="PRIVATE", headers={"WWW-Authenticate": "Bearer"})
        if status == 403:
            raise AppError("KHONG_PHAI_TRUONG_NHOM")
        if status == 409:
            raise AppError("EMAIL_DA_TON_TAI")
        if status == 422:
            raise AppError("THU_TU_THOI_GIAN_KHONG_HOP_LE")
        if status == 502:
            raise AppError("LOI_GOOGLE")
        raise HTTPException(status, detail="PRIVATE")

    with TestClient(api, raise_server_exceptions=False) as client:
        yield client


@pytest.mark.parametrize("status,code", [
    (400, "DU_LIEU_KHONG_HOP_LE"),
    (401, "CHUA_XAC_THUC"),
    (403, "KHONG_PHAI_TRUONG_NHOM"),
    (404, "KHONG_TIM_THAY"),
    (409, "EMAIL_DA_TON_TAI"),
    (422, "THU_TU_THOI_GIAN_KHONG_HOP_LE"),
    (500, "LOI_HE_THONG"),
    (502, "LOI_GOOGLE"),
])
def test_error_contract(http, status, code, caplog):
    path = {404: "/missing", 400: "/fixture/PRIVATE"}.get(status, f"/fixture/{status}")
    response = http.get(path)
    body = response.json()
    assert response.status_code == status == body["status"]
    assert response.headers["content-type"] == "application/problem+json"
    assert body["maLoi"] == code and body["type"] == "about:blank"
    assert body["title"].strip() and body["detail"].strip()
    assert not {"code", "message"} & body.keys()
    if status == 401:
        assert response.headers["www-authenticate"] == "Bearer"
    for secret in ("PRIVATE", "SELECT secret", "Traceback"):
        assert secret not in response.text + caplog.text
    print(status, body)


def test_distinguish_causes_for_same_status(http):
    generic, leader = http.get("/denied"), http.get("/fixture/403")
    assert generic.status_code == leader.status_code == 403
    assert generic.json()["maLoi"] == "KHONG_DU_QUYEN"
    assert leader.json()["maLoi"] == "KHONG_PHAI_TRUONG_NHOM"
    assert "PRIVATE" not in generic.text


def test_framework_http_error(http):
    response = http.post("/fixture/400")
    assert response.status_code == response.json()["status"] == 405
    assert response.json()["maLoi"] == "PHUONG_THUC_KHONG_HO_TRO"
    assert "GET" in response.headers["allow"]


@pytest.mark.parametrize("status", [400, 401, 403, 404, 409, 422, 500, 502])
def test_modules_passing_status_still_receive_problem_details(http, status):
    response = http.get(f"/legacy/{status}")
    assert response.status_code == response.json()["status"] == status
    assert response.headers["content-type"] == "application/problem+json"
    assert response.json()["maLoi"]
    if status == 401:
        assert response.headers["www-authenticate"] == "Bearer"
        assert response.json()["maLoi"] == "CHUA_XAC_THUC"
