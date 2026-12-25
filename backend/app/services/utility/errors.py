"""UTL-06. Chỉ trả thông điệp từ bảng mã chung, không chuyển tiếp dữ liệu lỗi."""
import logging
from http import HTTPStatus

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.schemas.error import ProblemDetails

logger = logging.getLogger(__name__)
PROBLEM_JSON = "application/problem+json"

# Mã mặc định cho lỗi do framework tạo ra.
DEFAULTS = {
    400: ("DU_LIEU_KHONG_HOP_LE", "Kiểm tra định dạng và các trường bắt buộc."),
    401: ("CHUA_XAC_THUC", "Cần đăng nhập bằng thông tin hợp lệ."),
    403: ("KHONG_DU_QUYEN", "Bạn không có quyền thực hiện thao tác này."),
    404: ("KHONG_TIM_THAY", "Không tìm thấy tài nguyên."),
    405: ("PHUONG_THUC_KHONG_HO_TRO", "Phương thức này không được hỗ trợ."),
    409: ("XUNG_DOT_DU_LIEU", "Dữ liệu xung đột với trạng thái hiện tại."),
    422: ("VI_PHAM_NGHIEP_VU", "Dữ liệu vi phạm quy tắc nghiệp vụ."),
    500: ("LOI_HE_THONG", "Đã xảy ra lỗi trong quá trình xử lý."),
    502: ("LOI_GOOGLE", "Không thể hoàn tất yêu cầu với Google."),
}

# Task chọn nguyên nhân cụ thể, không cần biết mã HTTP.
ERRORS = {code: (status, detail) for status, (code, detail) in DEFAULTS.items()}
ERRORS.update({
    "KHONG_PHAI_TRUONG_NHOM": (403, "Thao tác này chỉ dành cho trưởng nhóm."),
    "EMAIL_DA_TON_TAI": (409, "Email này đã được đăng ký."),
    "CHUA_LIEN_KET_GOOGLE": (409, "Tài khoản chưa liên kết với Google Calendar."),
    "THANH_VIEN_DA_TON_TAI": (409, "Người dùng này đã là thành viên của nhóm."),
    "KHONG_THE_XOA_TRUONG_NHOM": (409, "Không thể xóa trưởng nhóm khỏi nhóm."),
    "THU_TU_THOI_GIAN_KHONG_HOP_LE": (422, "Kiểm tra lại thời điểm bắt đầu và kết thúc."),
    "NGUOI_XEM_KHONG_THUOC_NHOM": (422, "Danh sách người xem chứa thành viên không thuộc nhóm."),
    "KHONG_PHAI_SU_KIEN_NHOM": (422, "Chỉ sự kiện nhóm mới hỗ trợ phân quyền người xem."),
})


class AppError(Exception):
    def __init__(self, code: str | int):
        # Các module đang ghép có thể vẫn truyền HTTP status của khung cũ.
        if isinstance(code, int):
            if code not in DEFAULTS:
                raise ValueError("Mã HTTP chưa đăng ký trong UTL-06.")
            code = DEFAULTS[code][0]
        if code not in ERRORS:
            raise ValueError("Mã lỗi chưa đăng ký trong UTL-06.")
        self.code = code
        self.status, self.detail = ERRORS[code]
        super().__init__(code)


def error_responses(*statuses: int) -> dict:
    return {
        status: {
            "description": HTTPStatus(status).phrase,
            "content": {PROBLEM_JSON: {"schema": {"$ref": "#/components/schemas/ProblemDetails"}}},
        }
        for status in statuses
    }


def document_errors(spec: dict) -> None:
    """Thay đúng 422 tự sinh của FastAPI bằng 400, giữ 422 do nghiệp vụ khai báo."""
    if not spec["paths"]:
        return
    schemas = spec.setdefault("components", {}).setdefault("schemas", {})
    schemas["ProblemDetails"] = ProblemDetails.model_json_schema()
    for path in spec["paths"].values():
        for operation in path.values():
            if not isinstance(operation, dict) or "responses" not in operation:
                continue
            responses = operation["responses"]
            content = responses.get("422", {}).get("content", {})
            schema = content.get("application/json", {}).get("schema", {})
            if schema.get("$ref") == "#/components/schemas/HTTPValidationError":
                del responses["422"]
                responses.setdefault("400", error_responses(400)[400])


def error_json(status: int, headers=None, *, cause: AppError | None = None) -> JSONResponse:
    if cause is not None:
        code, detail = cause.code, cause.detail
    else:
        code, detail = DEFAULTS.get(status, ("LOI_HTTP", "Không thể hoàn tất yêu cầu."))
    try:
        title = HTTPStatus(status).phrase
    except ValueError:
        title = "HTTP Error"
    if status == 401:
        headers = {"WWW-Authenticate": "Bearer", **(headers or {})}
    body = ProblemDetails(status=status, title=title, detail=detail, maLoi=code)
    return JSONResponse(body.model_dump(by_alias=True), status_code=status,
                        headers=headers, media_type=PROBLEM_JSON)


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def on_application_error(request: Request, exc: AppError):
        return error_json(exc.status, cause=exc)

    @app.exception_handler(HTTPException)
    async def on_http_error(request: Request, exc: HTTPException):
        return error_json(exc.status_code, exc.headers)

    @app.exception_handler(RequestValidationError)
    async def on_validation_error(request: Request, exc: RequestValidationError):
        return error_json(400)

    @app.middleware("http")
    async def on_unexpected_error(request: Request, call_next):
        try:
            return await call_next(request)
        except Exception as exc:
            logger.error("LOI_HE_THONG method=%s type=%s", request.method, type(exc).__name__)
            return error_json(500)
