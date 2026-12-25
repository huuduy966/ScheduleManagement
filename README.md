# Schedule Management

Bài tập lớn môn Phát triển phần mềm hướng dịch vụ. Nhóm mình làm lịch cá nhân, lịch nhóm, ghi chú công việc và đồng bộ với Google Calendar.

Backend đã có đủ **27/27 thao tác** (16 đường dẫn) cho tài khoản, liên kết Google, lịch/ghi chú cá nhân, quản lý nhóm, phân quyền Selective ACL và đồng bộ hai chiều với Google Calendar (`POST /api/sync/google`). **Lần đầu chạy, mọi người cứ kiểm tra [trang health](http://127.0.0.1:8000/health) trước.** Nếu thấy `{"status":"ok"}` thì server đã lên. Mở [Swagger](http://127.0.0.1:8000/docs) để thử các API.

### Nếu đã cài bản trước

Giữ file `.env` của máy mình. Kiểm tra `API_PREFIX=/api` và thêm `JWT_SECRET_KEY` theo hướng dẫn bên dưới nếu còn thiếu. Cài lại thư viện và nâng DB thử bằng các lệnh sau. Ai đã có PostgreSQL thì bỏ qua dòng Docker.

Nếu từng chạy bản thử có `AuthSessions` và `GoogleOAuthStates`, migration mới sẽ xóa hai bảng phiên tạm đó. Sao lưu dữ liệu cần giữ trước khi nâng cấp.

```powershell
docker compose up -d --wait db
cd backend
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m pip check
python -m alembic upgrade head
python -m pytest -q
```

Nếu các lệnh đều chạy được thì sang luôn [bước 4](#4-bật-api).

[Chạy lần đầu](#chạy-lần-đầu-trên-windows) · [Mở lại dự án](#những-lần-sau) · [Chia phần việc](#mỗi-người-bắt-đầu-từ-đâu) · [Gửi code](#gửi-code-lên-github) · [Gỡ lỗi](#nếu-chạy-chưa-được)

## Chạy lần đầu trên Windows

Mọi người cần **Git, Python 3.12 và Docker Desktop**. Ai đã có PostgreSQL thì có thể bỏ qua Docker và làm theo phần bên dưới. Các lệnh ở đây dùng PowerShell, mở trong VS Code cũng được.

### 1. Lấy code về máy

Mở PowerShell ở thư mục muốn lưu bài rồi chạy lần lượt các lệnh dưới đây. Repo công khai nên ai cũng có thể tải code về. Để đẩy nhánh lên repo nhóm, mọi người nhớ nhận lời mời cộng tác trên GitHub.

```powershell
git clone https://github.com/kyzfreal/ScheduleManagement.git
cd ScheduleManagement
python --version
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Nếu máy đã có thư mục dự án thì mở thẳng thư mục đó. Chỉ copy `.env.example` khi chưa có `.env` để tránh ghi đè cấu hình đang dùng.

**Để đăng nhập được**, chạy `python -c "import secrets; print(secrets.token_urlsafe(48))"` trên máy mình. Thêm dòng `JWT_SECRET_KEY=` vào `.env`, dán chuỗi vừa tạo sau dấu bằng và lưu lại. Mỗi máy dùng khóa riêng. Bộ test tự tạo khóa tạm.

### 2. Chọn một cách chạy PostgreSQL

**Dùng Docker Desktop** là cách mình đã thử trên Windows. Mở Docker Desktop rồi sửa hai dòng trong file `.env` cạnh README.

- Điền mật khẩu tự đặt sau `POSTGRES_PASSWORD=`.
- Thay chữ `CHANGE_ME` trong `DATABASE_URL` bằng **chính mật khẩu vừa điền**.

Mỗi máy dùng mật khẩu riêng. Dùng một chuỗi dài gồm chữ và số cho dễ điền vào URL. Để nguyên các dòng còn lại, lưu file rồi chạy ở thư mục `ScheduleManagement`:

```powershell
docker compose up -d --wait db
docker compose ps db
```

Thấy `healthy` ở cột STATUS là sang bước 3 được rồi. Docker chỉ chạy PostgreSQL. Phần Python mình chạy trực tiếp trên máy để sửa code cho tiện.

<details>
<summary>Máy đã có PostgreSQL, mình muốn dùng luôn</summary>

Tạo một database trống tên `schedule_acceptance`, dùng tài khoản có quyền tạo bảng trong database này. Trong `.env`, sửa `DATABASE_URL` cho khớp với tên đăng nhập, mật khẩu và cổng trên máy. Ví dụ nếu PostgreSQL chạy ở cổng 5432:

```dotenv
DATABASE_URL=postgresql+psycopg://ten_dang_nhap:mat_khau@127.0.0.1:5432/schedule_acceptance
```

Nếu mật khẩu có ký tự đặc biệt như `@` hay `#`, nhớ mã hóa chúng trong URL. Bộ test có thử ghi và hoàn tác dữ liệu, nên dùng database riêng có đuôi `_acceptance`. Bỏ qua các lệnh `docker compose` trong hướng dẫn này.

</details>

### 3. Cài thư viện và kiểm tra kết nối

Từ thư mục `ScheduleManagement`, chạy lần lượt các lệnh dưới đây. Nếu lệnh nào báo lỗi thì dừng ở đó để xem nguyên nhân, đừng chạy tiếp cả đoạn.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

Khi thấy `(.venv)` ở đầu dòng là có thể cài thư viện. Nếu chưa chắc, chạy `python -c "import sys; print(sys.executable)"` và kiểm tra đường dẫn có kết thúc bằng `backend\.venv\Scripts\python.exe` không. Nếu PowerShell báo chặn script, xem [cách chạy dự phòng](#nếu-chạy-chưa-được) trước khi cài.

```powershell
python -m pip install -r requirements.txt
python -m pip check
python -m alembic upgrade head
python -m pytest -q
```

Sau khi nâng database, chạy `python -m alembic current` để xem revision đang dùng. Tại bản này, kết quả là `d746bc2e1420 (head)`. Trong database có `Users`, `Groups`, `GroupMembers`, `ScheduleEvents`, `WorkNotes`, `EventAllowedViewers` và `GoogleSyncLogs`. Bảng `alembic_version` chỉ dùng để theo dõi migration. Bộ test `tests/foundation` kiểm tra khung, còn `tests/test_db.py` kiểm tra bảng và DTO.

### 4. Bật API

Vẫn ở cửa sổ PowerShell vừa chạy test, gõ:

```powershell
python -m uvicorn app.main:app --reload --no-access-log
```

Giữ cửa sổ này mở trong lúc làm bài. Vào [health](http://127.0.0.1:8000/health) để kiểm tra server, [Swagger](http://127.0.0.1:8000/docs) để thử API khi đã ghép, hoặc [openapi.json](http://127.0.0.1:8000/openapi.json) để xem cấu trúc dữ liệu. Nếu chỉ mở `http://127.0.0.1:8000/` thì sẽ thấy 404 vì nhóm chưa tạo trang chủ.

## Những lần sau

Mở PowerShell ở thư mục có file `compose.yaml`. Mỗi lần mở terminal mới, chỉ cần kích hoạt lại môi trường đã tạo. Nếu dùng PostgreSQL cài sẵn thì bỏ qua lệnh Docker.

```powershell
docker compose up -d --wait db
cd backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --no-access-log
```

Nếu vừa kéo code mới có thay đổi `requirements.txt` hoặc thư mục `migrations/versions`, chạy hai lệnh sau trong `backend` trước khi bật API:

```powershell
python -m pip install -r requirements.txt
python -m alembic upgrade head
```

Làm xong bấm **Ctrl+C** để tắt API, rồi gõ `deactivate` để thoát môi trường ảo. Nếu dùng Docker, quay lại thư mục gốc bằng `cd ..` rồi chạy `docker compose stop db`. Dữ liệu vẫn còn cho lần sau.

## Mỗi người bắt đầu từ đâu?

| Phần | Chỗ cần xem trước |
|---|---|
| Khánh · 4.1 và 4.5 | [Router chung](backend/app/api/v1/router.py) và [các tầng dịch vụ](backend/app/services). Mình phụ trách khung, nhóm, lịch nhóm và phân quyền. |
| Thanh Hiếu · 4.2 | Dùng lại `Base` trong [database.py](backend/app/core/database.py). Viết model ở [models](backend/app/models), DTO ở [schemas](backend/app/schemas). Nhớ import model trong [models/__init__.py](backend/app/models/__init__.py) để Alembic nhận ra bảng mới. |
| Duy · 4.3 và 4.4 | Xem xác thực JWT tại [get_current_user](backend/app/core/dependencies.py). Phần sự kiện và ghi chú cá nhân dùng chung đường dẫn với lịch nhóm, hai đứa mình thống nhất trước khi thêm router nhé. |
| Bá Hiếu · 4.6 | Đặt phần kết nối Google Calendar ở [utility](backend/app/services/utility). Để ý quy ước ngày kết thúc và lúc gửi lịch giới hạn ở dưới. |
| Khánh · giao diện chính | Mở [Swagger](http://127.0.0.1:8000/docs) để xem API đã ghép. Frontend đang được phép gọi từ `http://localhost:5173`. Nếu dùng cổng khác, thêm địa chỉ vào `CORS_ORIGINS` trong `.env` rồi khởi động lại API. |

### Thử đăng nhập và lịch cá nhân

Mở Swagger và tạo tài khoản qua `POST /api/auth/register` với `email`, `hoTen`, `matKhau`. Đăng nhập qua `POST /api/auth/login`. Trong **Authorize**, dán `accessToken`. Dùng `GET /api/users/me` để xem tên mình. Khi cập nhật qua PUT, nhớ gửi `hoTen`. Nếu đổi mật khẩu thì gửi cả `matKhauCu` và `matKhauMoi`.

Khi hết hạn, gửi `refreshToken` đến `POST /api/auth/refresh` và lưu cả hai token mới. Đổi mật khẩu sẽ thu hồi các phiên refresh cũ. Chạy một worker khi demo vì phiên refresh và state OAuth nằm trong RAM, tối đa lần lượt 30 ngày và 10 phút. Khởi động lại server thì đăng nhập lại.

Thử tạo sự kiện qua `POST /api/events` với nội dung sau.

```json
{
  "tieuDe": "Họp nhóm",
  "ngayBatDau": "2026-12-31",
  "ngayKetThuc": "2027-01-01",
  "muiGio": "Asia/Ho_Chi_Minh"
}
```

- Cả hai ngày đều có sự kiện. Với lịch có giờ, thay hai trường ngày bằng `gioBatDau` và `gioKetThuc` có múi giờ.
- `GET /api/events` nhận `from` và `to`. Ví dụ để lấy tháng 12, nhập `2026-12-01T00:00:00+07:00` và `2027-01-01T00:00:00+07:00`. Mốc cuối là đầu kỳ kế tiếp.
- `PUT /api/events/{maSuKien}` cần `tieuDe` và đúng một cặp thời gian, kể cả khi chỉ sửa tên. Có thể dùng lại ví dụ trên. Bỏ qua `muiGio` hoặc `moTa` để giữ giá trị hiện tại. Gửi `"moTa": null` để xóa mô tả. Không gửi `maNhom` khi sửa.
- `POST /api/notes` nhận `noiDung` và `maSuKien` nếu cần gắn ghi chú với sự kiện. Sửa ghi chú qua `PUT /api/notes/{maGhiChu}`. Khi xóa sự kiện, ứng dụng đánh dấu đã xóa và xóa các ghi chú đi kèm.

### Nếu cần thử Google

Phần lịch cá nhân và bộ test chạy được khi `GOOGLE_SYNC_ENABLED=false`. Để thử liên kết, cấu hình `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` và `GOOGLE_TOKEN_ENCRYPTION_KEY` trong `.env`. Tạo khóa mã hóa một lần bằng `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`. Giữ khóa đó để đọc lại token đã lưu.

Đăng ký đúng redirect URI trong Google Cloud. Sau khi gọi `GET /api/auth/google/link`, mở URL trả về và chọn **một** cách nhận kết quả theo cấu hình.

- Khi web nhận callback, web gửi `authorizationCode`, `redirectUri` và `state` tới `POST /api/auth/google/link` kèm Bearer. Giao diện nhận callback sẽ được ghép sau.
- Khi thử riêng backend, dùng `http://127.0.0.1:8000/api/auth/google/callback` làm redirect URI. Backend tự đổi mã. Mở lại `GET /api/users/me` để kiểm tra `daLienKetGoogle`. Không POST lại mã này.

`DELETE /api/auth/google/link` xóa liên kết trên ứng dụng. Khi cần dùng adapter, bật `GOOGLE_SYNC_ENABLED=true`. Hàm [personal_calendar](backend/app/services/task/google_oauth.py) lấy mã lịch và tạo client OAuth cho người đang đăng nhập. Task lấy ID người gọi từ `CurrentUser` và kết thúc giao dịch SQL trước khi gọi mạng. Không dùng lại client giữa hai người.

[Adapter Google](backend/app/services/utility/google_calendar_adapter.py) có hàm riêng `get_service_account_adapter()` cho lịch đã cấp quyền tường minh. Lịch cá nhân không tự chuyển sang Service Account. Khi PATCH, bỏ qua `mo_ta` nếu muốn giữ mô tả cũ, truyền `None` nếu muốn xóa. Khi đọc tăng dần, giữ cùng giá trị `single_events` với lượt đầu.

Nhánh này chưa có `POST /api/sync/google` hay nghiệp vụ nhóm 4.5. Việc liên kết tài khoản chưa tự đẩy sự kiện lên Google. Test mô phỏng phản hồi Google.

### Quy ước khi ghép thêm API

- **Thêm API** — [main.py](backend/app/main.py) đã gắn `/api`. Ví dụ muốn có `/api/groups` thì chỉ khai báo `/groups` rồi đăng ký router ở [api/v1/router.py](backend/app/api/v1/router.py). Xem [ví dụ khai báo Swagger](backend/tests/foundation/test_http.py) cho Bearer, `x-task-service`, `x-use-case`, `x-erd-column` và lỗi 422. Router `_test` chỉ dùng khi chạy test.
- **Trả lỗi** — Dùng `AppError` và `error_responses` trong `services/utility/errors.py`. Lỗi trả về ProblemDetails với `maLoi`; lỗi dữ liệu sai định dạng là 400, vi phạm quy tắc nghiệp vụ là 422.
- **Đọc và ghi dữ liệu** — Router viết bằng `def`, lấy Session qua `Depends(get_db)`. Mỗi Entity làm việc với một bảng và chỉ `flush()` khi cần. Task điều phối, `commit()` hoặc `rollback()`. Gọi Google sau khi kết thúc giao dịch SQL. Xem [ví dụ rollback](backend/tests/foundation/test_database.py).
- **Đặt tên** — Python dùng snake_case tiếng Việt, JSON dùng camelCase theo `app/schemas`; ví dụ `ma_nguoi_tao` tương ứng `maNguoiTao`.
- **Lịch cả ngày** — App tính cả ngày cuối. Nếu chỉ họp ngày 21/12 thì app lưu 21/12 đến 21/12. Khi gửi sang Google, adapter đổi ngày kết thúc thành 22/12. Khi đọc về thì trừ lại một ngày.
- **Lịch nhóm** — Phần phân quyền và sự kiện `GioiHan` cần ghép với mục 4.5 trước khi xử lý hoặc gửi sang Google.

- **Ngày giờ** — Task tạo và sửa sự kiện dùng [`check_time_order`](backend/app/services/utility/date_time.py); ngày cuối của sự kiện cả ngày được tính bao gồm.

### Khi API báo lỗi

Trong Task, có thể dùng `raise AppError("KHONG_PHAI_TRUONG_NHOM")`. Ở router khai báo `responses=error_responses(400, 401, 403)` theo các tình huống thực tế. Hai hàm nằm trong [UTL-06](backend/app/services/utility/errors.py). Nếu thao tác có lỗi nghiệp vụ, thêm 422 vào danh sách.

Các chỗ đang gọi `AppError(403)` vẫn chạy và trả mã chung `KHONG_DU_QUYEN`. Nếu biết nguyên nhân thì truyền mã cụ thể để giao diện báo đúng lỗi. Frontend đọc `maLoi` trong `application/problem+json`. Ví dụ khi người gọi đã đăng nhập nhưng thao tác chỉ dành cho trưởng nhóm, server trả HTTP 403 với nội dung sau.

```json
{
  "type": "about:blank",
  "title": "Forbidden",
  "status": 403,
  "detail": "Thao tác này chỉ dành cho trưởng nhóm.",
  "maLoi": "KHONG_PHAI_TRUONG_NHOM"
}
```

| HTTP | Khi nào gặp | Mã nhóm đang dùng |
|---|---|---|
| 400 | Thiếu trường, ID sai kiểu, trộn ngày và giờ | `DU_LIEU_KHONG_HOP_LE` |
| 401 | Thiếu token hoặc token không hợp lệ | `CHUA_XAC_THUC` |
| 403 | Thiếu quyền chung hoặc cần quyền trưởng nhóm | `KHONG_DU_QUYEN`, `KHONG_PHAI_TRUONG_NHOM` |
| 404 | Không tìm thấy hoặc sự kiện đã xóa mềm | `KHONG_TIM_THAY` |
| 409 | Xung đột dữ liệu hoặc trạng thái | `XUNG_DOT_DU_LIEU`, `EMAIL_DA_TON_TAI`, `CHUA_LIEN_KET_GOOGLE`, `THANH_VIEN_DA_TON_TAI`, `KHONG_THE_XOA_TRUONG_NHOM` |
| 422 | Sai nghiệp vụ, ví dụ kết thúc trước khi bắt đầu | `VI_PHAM_NGHIEP_VU`, `THU_TU_THOI_GIAN_KHONG_HOP_LE`, `NGUOI_XEM_KHONG_THUOC_NHOM`, `KHONG_PHAI_SU_KIEN_NHOM` |
| 500 | Lỗi xử lý ngoài dự kiến | `LOI_HE_THONG` |
| 502 | Google không phản hồi khi đồng bộ | `LOI_GOOGLE` |

**Quy ước phân tách `403` và `404`:** Tài nguyên không tồn tại hoặc sự kiện đã xóa mềm trả `404 KHONG_TIM_THAY`. Tài nguyên đang tồn tại nhưng người gọi không có quyền xem hoặc không phải trưởng nhóm trả `403` với `KHONG_DU_QUYEN` hoặc `KHONG_PHAI_TRUONG_NHOM` (thống nhất trên cả nhánh cá nhân 4.4 và nhánh nhóm 4.5).

Nếu đã lưu sự kiện rồi mới gặp lỗi Google, giữ sự kiện với trạng thái `ChoDongBo` hoặc `LoiDongBo` để thử lại. Khi cần thêm nguyên nhân lỗi, thêm vào bảng mã của UTL-06 và báo cho người làm giao diện.

<details>
<summary>Lệnh tạo migration cho người đang sửa model</summary>

Chạy trong `backend` sau khi đã đăng ký model. Đọc lại file mới trong `migrations/versions` trước khi nâng cấp database. Ai chỉ kéo code về chạy thì dùng `upgrade head` là đủ.

```powershell
.\.venv\Scripts\Activate.ps1
python -m alembic revision --autogenerate -m "describe model change"
python -m alembic upgrade head
python -m alembic current
python -m alembic heads
python -m alembic check
```

</details>

## Gửi code lên GitHub

Mỗi người làm trên một nhánh riêng để lúc ghép dễ xem phần nào thay đổi. Ví dụ khi bắt đầu phần nhóm, mình chạy từ thư mục gốc lúc đã lưu hết việc đang làm:

```powershell
git switch main
git pull --ff-only
git switch -c khanh/lich-nhom
```

Mọi người thay `khanh/lich-nhom` bằng tên nhánh của mình. Chỉ dùng `-c` khi tạo nhánh lần đầu. Trước khi đẩy code, chạy lại test trong `backend` và kiểm tra những file sắp gửi.

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m pytest -q
cd ..
git status --short
git add -p
git diff --cached
git commit -m "Thêm phần xem lịch nhóm"
git push -u origin HEAD
```

`git add -p` cho phép chọn từng đoạn đã sửa. Với file mới, dùng thêm `git add đường-dẫn-file`. Đổi lời nhắn commit cho đúng phần vừa làm, rồi lên GitHub mở **Pull request** vào `main`. Nhớ ghi ngắn gọn đã sửa gì và cách chạy thử để người xem đỡ phải đoán.

**Đừng đẩy `.env`, mật khẩu, token hay file khóa Google lên GitHub.** Nếu cần thêm biến cấu hình, ghi tên biến và giá trị mẫu vào `.env.example`.

## Nếu chạy chưa được

**Nếu PowerShell báo `running scripts is disabled`**, cứ ở trong thư mục `backend` và thay `python` ở đầu mỗi lệnh bằng `.\.venv\Scripts\python.exe`. Ví dụ, để cài thư viện, chạy `.\.venv\Scripts\python.exe -m pip install -r requirements.txt`. Cách này vẫn dùng đúng môi trường của dự án và không cần đổi chính sách chạy script trên máy.

| Lỗi gặp phải | Thử kiểm tra |
|---|---|
| Tải code được nhưng khi push lại báo lỗi 403 | Kiểm tra xem Git đang dùng đúng tài khoản đã nhận lời mời cộng tác chưa. |
| Đã cài thư viện nhưng vẫn báo `ModuleNotFoundError` | Kiểm tra terminal hiện tại đã kích hoạt `.venv` chưa. Trong `backend`, chạy `.\.venv\Scripts\Activate.ps1` rồi thử lại. |
| Docker báo cổng 55432 đã được dùng | Đổi cả `POSTGRES_PORT` và cổng trong `DATABASE_URL` sang cùng một số, rồi chạy lại Compose. |
| PostgreSQL báo sai mật khẩu | Kiểm tra hai chỗ điền mật khẩu trong `.env`. Nếu đã tạo DB từ trước, đổi file `.env` không tự đổi mật khẩu trong DB. Đừng xóa volume nếu còn cần dữ liệu. |
| Swagger trắng nhưng health vẫn chạy | Kiểm tra mạng vì Swagger tải giao diện từ CDN. Thử mở `/openapi.json` để kiểm tra riêng API. |
| Test báo cảnh báo HTTPX | Với phiên bản hiện tại, Starlette có một cảnh báo về TestClient. Xem dòng tổng kết cuối để phân biệt cảnh báo với test bị lỗi. |

Nếu vẫn vướng, gửi lên nhóm **lệnh vừa chạy, thư mục đang đứng và vài dòng lỗi cuối**. Nhớ che mật khẩu hoặc token trước khi chụp màn hình.
