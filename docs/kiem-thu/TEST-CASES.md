# Bộ test case Schedule Management

Chạy Collection theo thứ tự từ trên xuống. `A` là chủ dữ liệu và trưởng nhóm do `AUTH-01` tạo. `B` là người thứ hai do `AUTH-02` tạo, trở thành thành viên ở `GRP-02`. Các request cần đăng nhập dùng access token của vai trò ghi trong bảng. Ca lỗi kiểm tra mã HTTP, `application/problem+json` và `maLoi` nếu có ghi cụ thể.

## Môi trường và tài khoản

| Mã | Ưu tiên | Thao tác và dữ liệu | Kết quả mong đợi |
| --- | --- | --- | --- |
| SYS-01 | P0 | Gọi `GET /health` sau khi khởi động API QA. | `200`, `{ "status": "ok" }`. |
| SYS-02 | P0 | Gọi `GET /openapi.json` và đếm thao tác dưới `/api`. | `200`, 16 đường dẫn và 27 thao tác có trong hợp đồng. |
| AUTH-01 | P0 | `POST /api/auth/register` với email mới và mật khẩu hợp lệ của A. | `201`, trả đúng email, họ tên, mã người dùng; DTO không có `matKhauBam` hay `refreshToken`. |
| AUTH-02 | P0 | Đăng ký B bằng email khác. | `201`, trả đúng email và mã của B. |
| AUTH-03 | P0 | Đăng ký lại email của A. | `409`, `EMAIL_DA_TON_TAI`. |
| AUTH-04 | P1 | Đăng ký với email sai định dạng và mật khẩu `123`. | `400`, `DU_LIEU_KHONG_HOP_LE`. |
| AUTH-05 | P0 | `POST /api/auth/login` với email A và mật khẩu sai. | `401`, `CHUA_XAC_THUC`. |
| AUTH-06 | P0 | Đăng nhập A bằng mật khẩu đúng. | `200`, trả access token, refresh token và định danh của A. |
| AUTH-07 | P0 | `GET /api/users/me` khi thiếu Authorization. | `401`, `CHUA_XAC_THUC`. |
| AUTH-08 | P0 | Gọi `GET /api/users/me` bằng access token của A. | `200`, đúng mã A, chưa liên kết Google; DTO không có `matKhauBam` hay `refreshToken`. |
| AUTH-09 | P1 | `PUT /api/users/me` với họ tên mới của A. | `200`, giữ nguyên mã người dùng, trả họ tên mới. |
| AUTH-10 | P0 | `POST /api/auth/refresh` với refresh token vừa nhận của A. | `200`, trả access token cho A và refresh token mới khác token cũ. |
| AUTH-11 | P0 | Gửi lại refresh token cũ của A sau `AUTH-10`. | `401`, `CHUA_XAC_THUC`. |
| AUTH-12 | P0 | Đăng nhập B bằng mật khẩu hợp lệ. | `200`, trả access token và định danh của B. |

## Sự kiện cá nhân và ghi chú

| Mã | Ưu tiên | Thao tác và dữ liệu | Kết quả mong đợi |
| --- | --- | --- | --- |
| EVT-01 | P1 | A tạo sự kiện với giờ kết thúc trước giờ bắt đầu. | `422`, `THU_TU_THOI_GIAN_KHONG_HOP_LE`. |
| EVT-02 | P0 | A `POST /api/events`, sự kiện cả ngày `2030-01-15`. | `201`, có mã sự kiện, đúng ngày và `RiengTu`. |
| EVT-03 | P0 | A `PUT /api/events/{id}`, đổi thành `09:00–10:00 +07:00`. | `200`, đổi tiêu đề, xóa ngày cả ngày, giờ bắt đầu tương đương `02:00Z`. |
| EVT-04 | P0 | A `GET /api/events` với khoảng `01:00Z–02:30Z` ngày `2030-01-15`. | `200`, danh sách chỉ có sự kiện từ `EVT-02`. |
| EVT-05 | P1 | A truy vấn từ `03:00Z`, đúng thời điểm sự kiện kết thúc. | `200`, danh sách rỗng. |
| EVT-06 | P0 | B `GET /api/events/{id}` của sự kiện riêng tư của A. | `403`. |
| NOTE-01 | P0 | A `POST /api/notes` với `maSuKien` từ `EVT-02` và nội dung hợp lệ. | `201`, có mã ghi chú, đúng mã sự kiện và nội dung. |
| NOTE-02 | P0 | A `GET /api/notes?maSuKien={id}` với ID sự kiện. | `200`, trả đúng ghi chú vừa tạo. |
| NOTE-03 | P0 | A `PUT /api/notes/{id}` để đổi nội dung. | `200`, giữ nguyên mã ghi chú, nội dung đã đổi. |
| NOTE-04 | P0 | B sửa ghi chú của A. | `403`. |
| NOTE-05 | P0 | A `DELETE /api/notes/{id}`. | `204`, thân phản hồi rỗng. |
| NOTE-06 | P0 | A liệt kê lại ghi chú theo sự kiện. | `200`, danh sách rỗng. |
| EVT-07 | P0 | A `DELETE /api/events/{id}` sau khi kiểm tra ghi chú. | `204`, thân phản hồi rỗng. |
| EVT-08 | P0 | A mở lại sự kiện đã xóa. | `404`. |

## Nhóm và đồng bộ

| Mã | Ưu tiên | Thao tác và dữ liệu | Kết quả mong đợi |
| --- | --- | --- | --- |
| GRP-01 | P0 | A `POST /api/groups` với tên nhóm và lịch chung tắt. | `201`, có mã nhóm, A là trưởng nhóm và nhóm có một thành viên. |
| GRP-02 | P0 | A `POST /api/groups/{id}/members` với email của B. | `201`, đúng mã B, B là thành viên thường. |
| GRP-03 | P1 | A thêm B lần nữa bằng mã người dùng. | `409`, `THANH_VIEN_DA_TON_TAI`. |
| GRP-04 | P0 | B `GET /api/groups` sau khi được thêm. | `200`, có đúng nhóm của A, hai thành viên và B không phải trưởng nhóm. |
| GRP-05 | P0 | B `PUT /api/groups/{id}` để đổi tên nhóm. | `403`, `KHONG_PHAI_TRUONG_NHOM`. |
| GRP-06 | P0 | A `PATCH /api/groups/{id}/sharing` với `moLichChung: true`. | `200`, `moLichChung` là `true`. |
| GRP-07 | P0 | A tạo sự kiện công khai trong nhóm đã tạo. | `201`, trả ID sự kiện và đúng `maNhom`. |
| GRP-08 | P0 | A `PUT /api/events/{id}/viewers`, chọn chế độ `GioiHan` và chỉ chọn B. | `200`, đúng chế độ và danh sách mã người xem chỉ có B. |
| GRP-09 | P0 | B xem sự kiện đã được A cấp quyền. | `200`, đúng mã sự kiện, `danhSachNguoiXem` là `null` đối với B. |
| GRP-10 | P0 | A `DELETE /api/groups/{id}/members/{maND}` với mã B. | `204`, thân phản hồi rỗng. |
| GRP-11 | P0 | B mở lại sự kiện sau khi bị xóa khỏi nhóm. | `403`. |
| GRP-12 | P0 | A `DELETE /api/groups/{id}`. | `204`, thân phản hồi rỗng. |
| GRP-13 | P0 | A mở sự kiện thuộc nhóm vừa xóa. | `404`, sự kiện đã bị xóa theo nhóm. |
| SYNC-01 | P1 | A `POST /api/sync/google` với `huongDongBo: "Sai"`. | `400`, `DU_LIEU_KHONG_HOP_LE`. |
| SYNC-02 | P0 | A yêu cầu `HaiChieu` khi chưa liên kết Google. | `409`, `CHUA_LIEN_KET_GOOGLE`. |

## Ca tự động bổ sung trong Pytest

| Mã | Ưu tiên | Điều kiện hoặc thao tác | Kết quả mong đợi | Test có sẵn |
| --- | --- | --- | --- | --- |
| PY-01 | P0 | Gửi access token không hợp lệ, dùng refresh token để gọi hồ sơ hoặc đăng nhập lại sau khi đổi mật khẩu. | Token sai và refresh token cũ bị từ chối; mật khẩu mới đăng nhập được; mật khẩu trong DB được băm Argon2id. | `test_auth.py`, `foundation/test_jwt.py` |
| PY-02 | P0 | Kiểm tra khóa duy nhất, tham chiếu và giao dịch nhiều lần ghi trên PostgreSQL. | DB từ chối bản ghi vi phạm; lỗi giữa giao dịch không để lại dữ liệu được ghi một phần. | `test_db.py`, `foundation/test_database.py` |
| PY-03 | P1 | Gửi đồng thời thời gian cả ngày và theo giờ, thiếu cặp thời gian trong PUT, hoặc đổi tiêu đề và giữ múi giờ cũ. | Payload sai trả `400`; payload hợp lệ giữ múi giờ của bản ghi khi không gửi trường đó. | `test_personal.py`, `test_contract_integration.py`, `foundation/test_event_contract.py` |
| PY-04 | P0 | Kiểm tra ma trận quyền trưởng nhóm, thành viên được chọn, thành viên không được chọn và người ngoài. | Trả đúng các sự kiện và ghi chú từng vai trò được phép xem; thu hồi quyền khi rời nhóm; trưởng nhóm không thể bị xóa khỏi nhóm. | `test_groups.py`, `test_groups_unit.py` |
| PY-05 | P0 | Mô phỏng OAuth với state dùng một lần, PKCE, hủy cấp quyền và token Google nhận về. | State đã dùng bị từ chối và refresh token Google được mã hóa trước khi lưu. | `test_auth.py`, `test_temporary_auth.py` |
| PY-06 | P0 | Mô phỏng đẩy/kéo lịch, lỗi Google `410`, xung đột và lỗi từng phần. | Hết sync token thì lấy lại đầy đủ; phát hiện mục chờ đối soát; báo đúng số lỗi và giữ dữ liệu cục bộ khi adapter lỗi. | `test_sync.py`, `test_sync_unit.py`, `test_google_calendar_adapter.py`, `test_adapter_regression.py` |
| PY-07 | P0 | Gửi CORS preflight, payload sai và yêu cầu gây lỗi hợp đồng. | Origin hợp lệ được cho phép; mã HTTP và định dạng Problem Details đúng theo hợp đồng. | `foundation/test_http.py`, `foundation/test_errors.py` |

## Ca thao tác trên trình duyệt và Google thật

Các ca Google cần môi trường thử có tài khoản và lịch Google riêng, cấu hình OAuth với redirect URI khớp backend hoặc frontend, frontend ở chế độ API và `GOOGLE_SYNC_ENABLED=true` cho ca đồng bộ. Dùng [hướng dẫn OAuth của dự án](../../README.md) để chuẩn bị cấu hình.

| Mã | Ưu tiên | Điều kiện và bước thực hiện | Kết quả mong đợi |
| --- | --- | --- | --- |
| UI-01 | P0 | Đăng nhập tài khoản thử, mở Ghi chú, bấm F5, rồi đăng xuất và mở lại `/notes`. | Sau F5 vẫn ở Ghi chú và còn phiên hợp lệ. Sau đăng xuất, truy cập `/notes` quay về đăng nhập. |
| OAUTH-01 | P0 | Đăng nhập SOA, mở Hồ sơ, bấm liên kết Google, chọn tài khoản thử và cấp quyền. | Popup tự đóng và Hồ sơ hiển thị email Google đã liên kết. Có thể xác minh trạng thái bằng `GET /api/users/me`. |
| OAUTH-02 | P1 | Với tài khoản SOA chưa liên kết, mở popup và hủy cấp quyền trên Google. | Ứng dụng báo hủy hoặc từ chối cấp quyền; Hồ sơ vẫn chưa liên kết. |
| OAUTH-03 | P0 | Tạo một sự kiện thử trên SOA, gọi `POST /api/sync/google` với `huongDongBo: "DayLen"`, rồi đọc lại sự kiện trên Google Calendar. | `200`, `HoanTat`, đẩy một sự kiện và 0 lỗi. Tiêu đề, mô tả và giờ trên Google khớp dữ liệu SOA. |
| OAUTH-04 | P0 | Tạo một sự kiện khác trực tiếp trên lịch Google thử, gọi `POST /api/sync/google` với `huongDongBo: "KeoVe"`, rồi truy vấn lại lịch SOA. | `200`, `HoanTat`, kéo một sự kiện và 0 lỗi khi dùng lịch thử biệt lập. Tiêu đề, mô tả và giờ trên SOA khớp dữ liệu Google. |

Khi ghi kết quả, dùng một dòng cho mỗi mã ca với các cột `Commit`, `Môi trường`, `Kết quả thực tế`, `Pass / Fail / Blocked / Not run`, `Link bằng chứng hoặc mã lỗi`. Với Pytest, dùng tên test trong JUnit XML để liên kết lỗi về nhóm ca `PY-xx` tương ứng.
