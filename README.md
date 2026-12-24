# Schedule Management

Bài tập lớn môn Phát triển phần mềm hướng dịch vụ. Nhóm mình làm lịch cá nhân, lịch nhóm, ghi chú công việc và đồng bộ với Google Calendar.

Hiện tại đã có khung FastAPI, kết nối PostgreSQL và API đăng ký, đăng nhập. **Lần đầu chạy, mọi người cứ kiểm tra [trang health](http://127.0.0.1:8000/health) trước.** Nếu thấy `{"status":"ok"}` thì server đã lên. Mở [Swagger](http://127.0.0.1:8000/docs) để thử các API.



### Nếu đã cài bản trước

Giữ lại file `.env` của máy mình. Đổi riêng dòng `API_PREFIX=/api/v1` thành `API_PREFIX=/api` rồi khởi động lại server. Lần này có thêm `email-validator` và migration tạo bảng, nên nhớ cài lại thư viện và nâng database. Mở Docker Desktop nếu dùng Docker, sau đó chạy từ thư mục gốc. Ai dùng PostgreSQL cài sẵn bỏ qua dòng đầu.

```powershell
docker compose up -d --wait db
cd backend
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m pip check
python -m alembic upgrade head
python -m pytest tests/foundation tests/test_db.py -q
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
python -m pytest tests/foundation tests/test_db.py -q
```

Sau khi nâng database, chạy `python -m alembic current` để xem revision đang dùng. Tại bản này, kết quả là `a0b513fd138b (head)`. Trong database có `Users`, `Groups`, `GroupMembers`, `ScheduleEvents`, `WorkNotes`, `EventAllowedViewers` và `GoogleSyncLogs`. Bảng `alembic_version` chỉ dùng để theo dõi migration. Bộ test `tests/foundation` kiểm tra khung, còn `tests/test_db.py` kiểm tra bảng và DTO.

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
| Huế · 4.7 | Mở [Swagger](http://127.0.0.1:8000/docs) để xem API đã ghép. Frontend đang được phép gọi từ `http://localhost:5173`. Nếu dùng cổng khác, thêm địa chỉ vào `CORS_ORIGINS` trong `.env` rồi khởi động lại API. |

### Ghép phần của mình vào khung

**Xác thực JWT:** Đăng ký bằng `POST /api/auth/register` với `email`, `hoTen`, `matKhau`; đăng nhập tại `POST /api/auth/login`. Dùng `accessToken` cho Bearer và `refreshToken` tại `POST /api/auth/refresh`. `GET` và `PUT /api/users/me` xem hoặc cập nhật tài khoản; đổi mật khẩu thu hồi các refresh token cũ. Cấu hình `JWT_SECRET_KEY` bí mật trong `.env`.

**Liên kết Google Calendar:** Cấu hình `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` và `GOOGLE_TOKEN_ENCRYPTION_KEY`. Gọi `GET /api/auth/google/link` để nhận URL, sau đó callback về `GET /api/auth/google/callback` hoặc gửi `authorizationCode`, `redirectUri`, `state` tới `POST /api/auth/google/link`. URL callback phải trùng với cấu hình Google Cloud. `DELETE /api/auth/google/link` xóa liên kết cục bộ. Đã thử liên kết với Google thật; test tự động mô phỏng Google.


**Lịch và ghi chú cá nhân:** `/api/events` và `/api/notes` cung cấp các thao tác cá nhân. JSON dùng tên camelCase tiếng Việt theo DTO, ví dụ `tieuDe`, `ngayBatDau`, `ngayKetThuc`, `noiDung`. `GET /api/events` nhận `from`, `to` có múi giờ; ngày cuối của sự kiện cả ngày được tính bao gồm. Xóa sự kiện là xóa mềm và xóa ghi chú gắn với sự kiện. Nghiệp vụ nhóm và đồng bộ Google chưa được ghép.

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
| 404 | Không tìm thấy hoặc cần ẩn tài nguyên | `KHONG_TIM_THAY` |
| 409 | Xung đột, ví dụ email đã đăng ký | `XUNG_DOT_DU_LIEU`, `EMAIL_DA_TON_TAI` |
| 422 | Sai nghiệp vụ, ví dụ kết thúc trước khi bắt đầu | `VI_PHAM_NGHIEP_VU`, `THU_TU_THOI_GIAN_KHONG_HOP_LE` |
| 500 | Lỗi xử lý ngoài dự kiến | `LOI_HE_THONG` |
| 502 | Google không phản hồi khi đồng bộ | `LOI_GOOGLE` |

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
python -m pytest tests/foundation tests/test_db.py -q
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


### Cập nhật hợp đồng 4.3 và 4.4

API sử dụng DTO trong `app/schemas`: tên JSON là camelCase tiếng Việt, ví dụ `hoTen`, `matKhau`, `tieuDe`, `ngayBatDau`, `maSuKien`. Lỗi dùng `application/problem+json` và `maLoi`. Đăng ký tại `POST /api/auth/register`; liên kết Google dùng `/api/auth/google/link`, callback trực tiếp là `/api/auth/google/callback`. Nếu dùng callback này, đặt đúng URL trong `GOOGLE_REDIRECT_URI` và Google Cloud.

Refresh session và OAuth state/PKCE được lưu trong RAM bằng TTLCache: mất khi khởi động lại, giới hạn tương ứng 30 ngày và 10 phút, không chia sẻ giữa các tiến trình. Cần chạy một worker hoặc dùng kho lưu trữ chung nếu triển khai nhiều worker. Google refresh token vẫn được mã hóa và lưu ở Users. Khi cập nhật database hiện có, migration mới xóa hai bảng phiên tạm cũ; cần sao lưu và kiểm tra môi trường trước khi chạy migration. Lịch nhóm chưa được triển khai tại đây, các yêu cầu có `maNhom` được từ chối cho tới khi ghép nghiệp vụ nhóm.
