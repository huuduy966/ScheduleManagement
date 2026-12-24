"""Hợp đồng thời gian ở biên HTTP. Không ghi sự kiện hay gọi Google."""
import pytest

from app.schemas import CreateEventRequest
from app.services.utility.date_time import check_time_order
from app.services.utility.errors import error_responses

URL = "/api/_test/time"
DAY = {"tieuDe": "Nghỉ", "ngayBatDau": "2026-12-25", "ngayKetThuc": "2026-12-25"}
HOUR = {"tieuDe": "Họp", "gioBatDau": "2026-12-25T09:00:00+07:00",
        "gioKetThuc": "2026-12-25T03:00:00Z"}


def mount_time_sample(api):
    @api.post(URL, responses=error_responses(400, 422))
    def check_time(data: CreateEventRequest):
        check_time_order(data)
        return {"tieuDe": data.tieu_de}


@pytest.fixture(autouse=True)
def sample(api):
    mount_time_sample(api)


@pytest.mark.parametrize("payload", [DAY, HOUR])
def test_valid_time(client, payload):
    response = client.post(URL, json=payload)
    assert response.status_code == 200 and response.json() == {"tieuDe": payload["tieuDe"]}


@pytest.mark.parametrize("payload", [
    {}, {"tieuDe": "Họp"}, {**DAY, "tieuDe": " "}, {**DAY, "tieuDe": "a" * 256},
    {**DAY, **HOUR}, {**DAY, "gioBatDau": HOUR["gioBatDau"]},
    {**HOUR, "gioKetThuc": None}, {**HOUR, "gioBatDau": "2026-12-25T09:00:00"},
    {**DAY, "ngayBatDau": "2026-12-25T00:00:00"}, {**HOUR, "gioBatDau": 0},
])
def test_invalid_format(client, payload):
    result = client.post(URL, json=payload)
    assert result.status_code == 400
    assert result.json()["maLoi"] == "DU_LIEU_KHONG_HOP_LE"


def test_malformed_json(client):
    result = client.post(URL, content='{"tieuDe": PRIVATE', headers={"Content-Type": "application/json"})
    assert result.status_code == 400 and "PRIVATE" not in result.text


@pytest.mark.parametrize("payload", [
    {**HOUR, "gioKetThuc": "2026-12-25T02:00:00Z"},
    {**HOUR, "gioKetThuc": "2026-12-25T01:59:59Z"},
    {**DAY, "ngayKetThuc": "2026-12-24"},
])
def test_wrong_order(client, payload):
    result = client.post(URL, json=payload)
    assert result.status_code == 422
    assert result.json()["maLoi"] == "THU_TU_THOI_GIAN_KHONG_HOP_LE"
    print(result.json())


def test_schema_matches_samples(client):
    spec = client.get("/openapi.json").json()
    op = spec["paths"][URL]["post"]
    assert op["requestBody"]["content"]["application/json"]["schema"]["$ref"].endswith("/CreateEventRequest")
    schema = spec["components"]["schemas"]["CreateEventRequest"]
    assert "tieuDe" in schema["required"]
    assert schema["properties"]["tieuDe"]["minLength"] == 1
    assert {tuple(c["required"]) for c in schema["oneOf"]} == {
        ("ngayBatDau", "ngayKetThuc"), ("gioBatDau", "gioKetThuc")}
    for status in ["400", "422"]:
        content = op["responses"][status]["content"]
        assert set(content) == {"application/problem+json"}
        assert content["application/problem+json"]["schema"]["$ref"].endswith("/ProblemDetails")
