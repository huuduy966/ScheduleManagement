# Schedule Management (Astral)

Bài tập lớn môn Phát triển phần mềm hướng dịch vụ. Hệ thống quản lý lịch cá nhân, lịch nhóm, ghi chú công việc, phân quyền chọn lọc (Selective ACL) và đồng bộ hai chiều với Google Calendar.

**Trạng thái hiện tại trên `main`:**
- **Backend (`backend/`):** Hoàn thiện đủ **16 đường dẫn / 27 thao tác** (3 POST công khai, 24 thao tác Bearer JWT) bám sát đặc tả 2.3.2 — gồm tài khoản, liên kết Google OAuth (`API-04`), lịch & ghi chú cá nhân/nhóm, quản lý nhóm/thành viên/chia sẻ, Selective ACL (`API-08`) và đồng bộ hai chiều Google Calendar (`API-16`).
- **Frontend Astral (`frontend/`):** Hoàn thiện **FE-0 → FE-7** (React + TypeScript + Vite + `fetch` chuẩn), hỗ trợ hai chế độ:
  - **Dữ liệu mẫu (`VITE_DATA_SOURCE=mock`, mặc định):** Chạy ngay giao diện mà không cần bật backend hay DB.
  - **Nối FastAPI thật (`VITE_DATA_SOURCE=api`):** Tích hợp đầy đủ 27/27 API, single-flight refresh token, giữ nguyên giao diện Astral V3.3.

**Kiểm tra nhanh khi server đã bật:** [Health](http://127.0.0.1:8000/health) (`{"status":"ok"}`) · [Swagger UI](http://127.0.0.1:8000/docs) · [OpenAPI JSON](http://127.0.0.1:8000/openapi.json) · [Frontend](http://localhost:5173)

[Chạy lần đầu](#chạy-lần-đầu-trên-windows) · [Chạy Frontend Astral](#4-chạy-giao-diện-astral-frontend) · [Kết nối Google Calendar](#kết-nối-và-đồng-bộ-google-calendar) · [Những lần sau](#những-lần-sau) · [Bảng mã lỗi](#khi-api-báo-lỗi) · [Gửi code](#gửi-code-lên-github) · [Gỡ lỗi](#nếu-chạy-chưa-được)

---

## Chạy lần đầu trên Windows

Yêu cầu: **Git, Python 3.12, Node.js (20+ / đã thử Node 24.19.0) và Docker Desktop** (hoặc PostgreSQL cài sẵn). Các lệnh bên dưới dùng PowerShell.

### 1. Lấy code và cấu hình `.env` backend

```powershell
git clone https://github.com/kyzfreal/ScheduleManagement.git
cd ScheduleManagement
python --version
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Tạo khóa JWT riêng (tối thiểu 32 byte) rồi dán vào dòng `JWT_SECRET_KEY=` trong `.env` (bỏ dấu `#` ở đầu dòng):

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

> Lưu ý: Bộ `pytest` tự tạo khóa tạm khi chạy test, nhưng **khi bật server thật để đăng nhập từ UI hoặc Swagger thì bắt buộc phải có `JWT_SECRET_KEY` trong `.env`**.

### 2. Chạy PostgreSQL

**Cách 1 — Docker Desktop (khuyên dùng):** Mở Docker Desktop, sửa 2 dòng trong `.env`:
- Điền mật khẩu tự đặt sau `POSTGRES_PASSWORD=`.
- Thay `CHANGE_ME` trong `DATABASE_URL` bằng **chính mật khẩu đó**.

Rồi chạy tại thư mục gốc `ScheduleManagement`:

```powershell
docker compose up -d --wait db
docker compose ps db
```

Thấy `healthy` ở cột `STATUS` là đạt.

<details>
<summary>Cách 2 — Dùng PostgreSQL cài sẵn trên máy</summary>

Tạo database trống (ví dụ `schedule_acceptance`) và cập nhật `DATABASE_URL` trong `.env` khớp với user, mật khẩu và cổng:

```dotenv
DATABASE_URL=postgresql+psycopg://ten_dang_nhap:mat_khau@127.0.0.1:5432/schedule_acceptance
```

Nếu mật khẩu có ký tự đặc biệt (`@`, `#`, ...), nhớ URL-encode trước. Bỏ qua các lệnh `docker compose`.

</details>

### 3. Cài đặt Backend, nâng cấp DB và bật API

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m pip check
python -m alembic upgrade head
python -m pytest -q
```

Migration hiện tại là `d746bc2e1420 (head)` gồm 7 bảng nghiệp vụ: `Users`, `Groups`, `GroupMembers`, `ScheduleEvents`, `WorkNotes`, `EventAllowedViewers`, `GoogleSyncLogs` (cùng bảng theo dõi `alembic_version`).

Khởi động FastAPI (chạy **1 worker** khi demo vì refresh session và OAuth `state` đang lưu trong RAM):

```powershell
python -m uvicorn app.main:app --reload --no-access-log
```

Mở [health](http://127.0.0.1:8000/health) để xác nhận `{"status":"ok"}`, hoặc [Swagger](http://127.0.0.1:8000/docs) để thử 27 API.

### 4. Chạy giao diện Astral (`frontend/`)

Mở một cửa sổ PowerShell mới tại thư mục gốc `ScheduleManagement`:

```powershell
cd frontend
npm ci
```

- **Chế độ dữ liệu mẫu (không cần bật backend):**
  Chạy thẳng `npm run dev` rồi mở `http://localhost:5173` (mặc định `VITE_DATA_SOURCE=mock`, tự vào tài khoản mẫu `101`, có `SampleSettings` để chuyển nhanh 101–104).

- **Chế độ nối FastAPI thật (`VITE_DATA_SOURCE=api`):**
  Tạo tệp `frontend/.env.local` (file này đã được `.gitignore`, **không commit lên Git**):

  ```dotenv
  VITE_DATA_SOURCE=api
  VITE_API_BASE_URL=http://127.0.0.1:8000/api
  ```

  Đảm bảo backend đang chạy ở cổng `8000` (mặc định `CORS_ORIGINS` trong `.env` đã cho phép `http://localhost:5173`). Nếu dùng cổng frontend khác, thêm origin đó vào `CORS_ORIGINS` rồi khởi động lại `uvicorn`. Sau đó chạy:

  ```powershell
  npm run dev
  ```

  Mở `http://localhost:5173`: ứng dụng vào `/login`, không hiển thị dữ liệu mẫu, không tự fallback về mock khi lỗi mạng. `accessToken` giữ trong bộ nhớ, `refreshToken` lưu ở `sessionStorage` để khôi phục phiên khi bấm `F5` trong cùng tab (tự xóa khi đóng tab hoặc đăng xuất; khởi động lại backend cũng cần đăng nhập lại).

Xem chi tiết phím tắt, kéo thả, chuyển cảnh và vị trí chỉnh CSS/theme trong [frontend/README.md](frontend/README.md).

[Kế hoạch kiểm thử API, môi trường QA, Postman Collection và Pytest](docs/kiem-thu/README.md).

**Các lệnh kiểm thử frontend (chạy trong `frontend/`):**

```powershell
npm run check      # TypeScript + ESLint
npm test           # Unit test (Vitest — 72/72)
npm run build      # Build production
npm run e2e        # Playwright Edge trên dữ liệu mẫu (64/64, cổng 5174)
npm run e2e:live   # Playwright Edge nối FastAPI thật ở cổng 8000 (cần CORS gồm localhost:5175)
```

---

## Kết nối và đồng bộ Google Calendar

Hệ thống chạy bình thường mọi chức năng lịch/ghi chú/nhóm khi `GOOGLE_SYNC_ENABLED=false`. Để **liên kết và đồng bộ hai chiều thật với Google Calendar**, làm theo 3 bước sau:

### Bước 1 · Tạo OAuth 2.0 Client trên Google Cloud Console (Google Auth Platform)

Google đã chuyển màn hình `OAuth consent screen` cũ sang giao diện **Google Auth Platform** với các mục riêng ở menu trái (`Overview`, `Branding`, `Audience`, `Data Access`, `Clients`).

1. Vào [Google Cloud Console](https://console.cloud.google.com/), chọn hoặc tạo project.
2. Mở **APIs & Services → Library**, tìm và bật **Google Calendar API**.
3. Mở **Google Auth Platform → Overview** *(nếu bấm **APIs & Services → OAuth consent screen**, Google sẽ chuyển về đây)*:
   - **Nếu là project mới chưa thiết lập:** Bấm **Get started** → điền **App Information** (tên ứng dụng, email hỗ trợ) → ở mục **Audience**, chọn **External** *(với Gmail cá nhân không thuộc Google Workspace, tùy chọn **Internal** sẽ bị khóa)* → điền **Contact Information** → tích đồng ý chính sách và bấm **Create**.
   - **Nếu project đã thiết lập trước đó:** Bỏ qua nút **Get started** và chỉnh trực tiếp ở các mục menu trái bên dưới (`Branding`, `Audience`, `Data Access`, `Clients`).
4. Mở **Google Auth Platform → Audience**:
   - Đảm bảo **User type** là **External** và **Publishing status** là **Testing**.
   - Tại mục **Test users**, bấm **+ Add users** và thêm các địa chỉ Gmail sẽ dùng để thử nghiệm.
5. Mở **Google Auth Platform → Data Access**:
   - Bấm **Add or remove scopes**, thêm đủ 3 scope backend yêu cầu:
     - `openid`
     - `email`
     - `https://www.googleapis.com/auth/calendar`
   - Bấm **Update → Save**.
6. Mở **Google Auth Platform → Clients → + Create client** *(hoặc **APIs & Services → Credentials → + Create Credentials → OAuth client ID**)*:
   - **Application type:** **Web application**.
   - **Authorized redirect URIs** — chọn **một** trong hai cách (không trộn lẫn):
     - **Cách A — Khuyên dùng khi demo cả Web Astral lẫn Swagger:**
       `http://127.0.0.1:8000/api/auth/google/callback`
       *(Backend tự đổi mã OAuth rồi chuyển popup về trang hoàn tất của Astral. Tab chính giữ phiên đăng nhập.)*
     - **Cách B — Redirect về trang frontend SPA:**
       `http://localhost:5173/sync` (hoặc `/profile`)
       *(Astral mở tab mới để xác thực và gửi kết quả về tab gốc qua `BroadcastChannel`, giữ nguyên phiên JWT trong bộ nhớ trên tab gốc. Nếu trình duyệt chặn tab mới, cho phép popup rồi thử lại.)*
   - Bấm **Create**, rồi sao chép **Client ID** và **Client secret**.

### Bước 2 · Cấu hình `.env` ở thư mục gốc repo

Sinh khóa mã hóa Fernet một lần (giữ cố định khóa này để giải mã các refresh token đã lưu trong DB):

```powershell
cd backend
.\.venv\Scripts\python.exe -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Mở `.env` ở thư mục gốc `ScheduleManagement`, bỏ dấu `#` và điền các biến sau:

```dotenv
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
GOOGLE_REDIRECT_URI=http://127.0.0.1:8000/api/auth/google/callback
GOOGLE_FRONTEND_ORIGIN=http://localhost:5173
GOOGLE_TOKEN_ENCRYPTION_KEY=chuoi-fernet-vua-sinh
GOOGLE_SYNC_ENABLED=true
```

> **Quan trọng:** `GOOGLE_REDIRECT_URI` phải khớp **từng ký tự** (kể cả `127.0.0.1` vs `localhost`, `http`, cổng, đường dẫn) với Authorized redirect URI đã đăng ký trên Google Cloud Console. Khởi động lại `uvicorn` (giữ **1 worker**) sau khi sửa `.env`. Không bao giờ commit `.env`, client secret hoặc khóa Fernet lên GitHub.

Với Cách A, đặt `GOOGLE_FRONTEND_ORIGIN` trùng giao thức, tên máy và cổng của tab Astral, đồng thời cho phép origin đó trong `CORS_ORIGINS`. Mặc định là `http://localhost:5173`. Chỉ dùng HTTP trên loopback. Máy chủ frontend cần chuyển đường dẫn `/oauth/google/complete` về ứng dụng SPA. Đường dẫn này chỉ nhận kết quả từ backend, không cần đăng ký thêm trên Google.

### Bước 3 · Liên kết và đồng bộ

**Từ giao diện Astral (`/profile` hoặc `/sync`, khi `VITE_DATA_SOURCE=api`):**
1. Đăng nhập tài khoản cá nhân → vào **Hồ sơ** hoặc **Đồng bộ**.
2. Bấm **Liên kết Google** → xác thực bằng Gmail đã thêm vào Test users và cấp quyền.
   - Với **Cách A**, backend trả 303 tới `/oauth/google/complete`. Popup gửi kết quả qua BroadcastChannel và tự đóng khi tab gốc xác nhận đã nhận. Tab gốc đọc lại hồ sơ, không gửi lại mã Google.
   - Với **Cách B**: tab phụ chuyển `?code=...&state=...` (hoặc `?error=...`) về tab gốc qua `BroadcastChannel`; tab gốc kiểm tra `state`, gọi `POST /api/auth/google/link` đúng 1 lần rồi đọc lại hồ sơ.
   - Giữ tab ban đầu ở trang đang liên kết. Nếu popup bị chặn, bấm **Mở Google để liên kết**. Nếu trình duyệt không tự đóng cửa sổ, đóng thủ công và trở về tab cũ. Với Cách A, mở **Chưa nhận được kết quả?** để kiểm tra lại khi cần.
3. Tại `/sync`, chọn lịch (**Cá nhân** hoặc **Nhóm** bạn làm trưởng nhóm) rồi bấm **Đồng bộ ngay** (`POST /api/sync/google` với `huongDongBo: "HaiChieu"`). Sau khi xong, hệ thống hiện số lượng `Đẩy lên`, `Kéo về`, `Lỗi`, `Chờ đối soát` và tải lại trạng thái từng sự kiện (`NoiBo`, `ChoDongBo`, `DaDongBo`, `LoiDongBo`, `ChoDoiSoat`).
4. Khi muốn ngắt kết nối: bấm **Hủy liên kết** (`DELETE /api/auth/google/link` → `204`).

**Từ Swagger (`http://127.0.0.1:8000/docs`):**
1. Đăng nhập qua `POST /api/auth/login` → dán `accessToken` vào nút **Authorize**.
2. Gọi `GET /api/auth/google/link` → mở `url` trả về trên trình duyệt để cấp quyền (nếu dùng Cách A, backend tự đổi mã xong kiểm tra lại bằng `GET /api/users/me` thấy `daLienKetGoogle: true`).
3. Gọi `POST /api/sync/google` với body:
   ```json
   {
     "huongDongBo": "HaiChieu",
     "maNhom": null
   }
   ```
   *(Thay `maNhom` bằng ID nhóm nếu đồng bộ lịch nhóm — chỉ trưởng nhóm được phép gọi.)*

**Lưu ý nghiệp vụ đồng bộ:**
- Chưa liên kết Google mà gọi đồng bộ sẽ trả `409 CHUA_LIEN_KET_GOOGLE`.
- Nếu Google lỗi tạm thời hoặc `GOOGLE_SYNC_ENABLED=false`, API trả `502 LOI_GOOGLE` nhưng **dữ liệu lịch nội bộ vẫn được giữ nguyên** (`ChoDongBo` / `LoiDongBo`) để thử lại.
- Sự kiện cả ngày trong app tính **bao gồm ngày cuối** (VD: `2026-12-21` → `2026-12-21`). Khi đẩy lên Google, adapter tự cộng 1 ngày cho `end.date` (`2026-12-22`), và tự trừ 1 ngày khi kéo về.
- `GOOGLE_SERVICE_ACCOUNT_FILE` là tùy chọn riêng cho lịch đã cấp quyền tường minh cho Service Account; lịch cá nhân dùng OAuth của từng người dùng, không tự chuyển sang Service Account.

---

## Những lần sau

```powershell
# Terminal 1 — DB & Backend
docker compose up -d --wait db
cd backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --no-access-log

# Terminal 2 — Frontend
cd frontend
npm run dev
```

Nếu vừa kéo code mới có thay đổi `requirements.txt`, `migrations/versions/` hoặc `frontend/package-lock.json`:
- Trong `backend`: `python -m pip install -r requirements.txt` và `python -m alembic upgrade head`.
- Trong `frontend`: `npm ci`.

Tắt bằng **Ctrl+C**, thoát venv bằng `deactivate`, dừng DB bằng `docker compose stop db`.

---

## Cấu trúc dự án & phân công

```text
ScheduleManagement/
├── backend/
│   ├── app/
│   │   ├── api/v1/          # Router: auth, personal (events/notes), groups, sync
│   │   ├── core/            # config, database, dependencies (JWT CurrentUser)
│   │   ├── models/          # 7 bảng SQLAlchemy + enums
│   │   ├── schemas/         # Pydantic DTO camelCase (ProblemDetails, ...)
│   │   └── services/
│   │       ├── utility/     # UTL-01..06 (errors, date_time, google_calendar_adapter, ...)
│   │       ├── entity/      # ENT-01..07 (1 bảng / file, không commit)
│   │       └── task/        # TSK-01..10 (nghiệp vụ, ACL, sync, transaction)
│   ├── migrations/          # Alembic (head: d746bc2e1420)
│   └── tests/               # 149 unit & integration tests (pytest)
├── frontend/
│   ├── src/
│   │   ├── components/      # ui/, layout/, astral/
│   │   ├── features/        # auth, calendar, events, groups, notes, profile, sync
│   │   ├── pages/           # Calendar, Login, Register, Profile, Notes, Groups, Sync
│   │   ├── services/        # http.ts (fetch + single-flight refresh) & 6 API services
│   │   ├── mocks/           # Dữ liệu mẫu M0–M5 cho chế độ VITE_DATA_SOURCE=mock
│   │   ├── styles/          # themes (light/dark), dimensions, typography, motion
│   │   └── types/           # DTO khớp OpenAPI backend
│   ├── tests/               # Vitest (72 tests)
│   └── e2e/                 # Playwright Edge mock (64 tests) & e2e/live/ (FastAPI thật)
├── compose.yaml             # PostgreSQL 16 local (cổng 55432)
└── .env.example             # Mẫu biến môi trường backend
```

| Phần | Đầu mối & tệp chính |
|---|---|
| 4.1 & 4.5 (Khung, Nhóm, Lịch nhóm, ACL) | Khánh — [router.py](backend/app/api/v1/router.py), [groups.py](backend/app/api/v1/groups.py), [task/groups.py](backend/app/services/task/groups.py), [task/group_schedule.py](backend/app/services/task/group_schedule.py) |
| 4.2 (Models, Schemas, DB) | Thanh Hiếu — [models/](backend/app/models), [schemas/](backend/app/schemas) |
| 4.3 & 4.4 (Auth, JWT, Lịch/Ghi chú cá nhân) | Duy — [api/v1/auth.py](backend/app/api/v1/auth.py), [api/v1/personal.py](backend/app/api/v1/personal.py), [dependencies.py](backend/app/core/dependencies.py) |
| 4.6 (Google Calendar Adapter & `API-16`) | Bá Hiếu & Khánh — [google_calendar_adapter.py](backend/app/services/utility/google_calendar_adapter.py), [task/sync.py](backend/app/services/task/sync.py), [api/v1/sync.py](backend/app/api/v1/sync.py) |
| Frontend Astral (FE-0 → FE-7) | Khánh — [frontend/README.md](frontend/README.md), [services/http.ts](frontend/src/services/http.ts) |

---

## Khi API báo lỗi

Mọi lỗi trả về `application/problem+json` theo chuẩn `ProblemDetails` với trường `maLoi` từ [UTL-06](backend/app/services/utility/errors.py):

```json
{
  "type": "about:blank",
  "title": "Forbidden",
  "status": 403,
  "detail": "Thao tác này chỉ dành cho trưởng nhóm.",
  "maLoi": "KHONG_PHAI_TRUONG_NHOM"
}
```

| HTTP | Khi nào gặp | `maLoi` nhóm đang dùng |
|---|---|---|
| 400 | Thiếu trường, ID sai kiểu, trộn ngày và giờ | `DU_LIEU_KHONG_HOP_LE` |
| 401 | Thiếu token hoặc token không hợp lệ/hết hạn | `CHUA_XAC_THUC` |
| 403 | Thiếu quyền xem hoặc không phải trưởng nhóm | `KHONG_DU_QUYEN`, `KHONG_PHAI_TRUONG_NHOM` |
| 404 | Không tìm thấy hoặc sự kiện đã xóa mềm | `KHONG_TIM_THAY` |
| 409 | Xung đột dữ liệu hoặc trạng thái | `XUNG_DOT_DU_LIEU`, `EMAIL_DA_TON_TAI`, `CHUA_LIEN_KET_GOOGLE`, `THANH_VIEN_DA_TON_TAI`, `KHONG_THE_XOA_TRUONG_NHOM` |
| 422 | Vi phạm nghiệp vụ (VD: giờ kết thúc ≤ giờ bắt đầu) | `VI_PHAM_NGHIEP_VU`, `THU_TU_THOI_GIAN_KHONG_HOP_LE`, `NGUOI_XEM_KHONG_THUOC_NHOM`, `KHONG_PHAI_SU_KIEN_NHOM` |
| 500 | Lỗi xử lý ngoài dự kiến / thiếu cấu hình server | `LOI_HE_THONG` |
| 502 | Google không phản hồi hoặc `GOOGLE_SYNC_ENABLED=false` | `LOI_GOOGLE` |

**Quy ước phân tách `403` và `404`:** Tài nguyên không tồn tại hoặc sự kiện đã xóa mềm trả `404 KHONG_TIM_THAY`. Tài nguyên đang tồn tại nhưng người gọi không có quyền xem hoặc không phải trưởng nhóm trả `403` với `KHONG_DU_QUYEN` hoặc `KHONG_PHAI_TRUONG_NHOM`.

**Quy ước thời gian:** `GET /api/events` nhận `from` và `to` dạng RFC 3339 có offset (URL-encode dấu `+` thành `%2B`). Không truyền `maNhom` chỉ trả lịch cá nhân; truyền `maNhom` trả lịch nhóm theo quyền ACL. `PUT /api/events/{maSuKien}` luôn cần `tieuDe` và đúng một cặp thời gian; bỏ qua `muiGio`/`moTa` để giữ giá trị cũ, gửi `"moTa": null` để xóa mô tả. Các thao tác `DELETE` trả `204 No Content` (không có body JSON).

---

## Gửi code lên GitHub

```powershell
git switch main
git pull --ff-only
git switch -c ten-ban/mo-ta-ngan
# ... chỉnh sửa và chạy test backend/frontend ...
git status --short
git add <duong-dan-file>
git commit -m "Mô tả thay đổi ngắn gọn"
git push -u origin HEAD
```

Sau đó mở **Pull request** vào `main`. **Tuyệt đối không commit `.env`, `frontend/.env.local`, mật khẩu, token hay file khóa Google lên GitHub.**

---

## Nếu chạy chưa được

**Nếu PowerShell báo `running scripts is disabled`:** Thay `python` bằng `.\.venv\Scripts\python.exe` ngay trong thư mục `backend`.

| Lỗi gặp phải | Cách kiểm tra |
|---|---|
| `POST /api/auth/login` trả `500` | Kiểm tra đã bỏ dấu `#` và điền `JWT_SECRET_KEY` (≥32 byte) trong `.env` chưa, sau đó khởi động lại `uvicorn`. |
| `GET /api/auth/google/link` trả `500` | Thiếu một trong 4 biến `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GOOGLE_TOKEN_ENCRYPTION_KEY` (hoặc khóa Fernet sai định dạng). |
| Google báo `redirect_uri_mismatch` | `GOOGLE_REDIRECT_URI` trong `.env` phải khớp từng ký tự với Authorized redirect URI trên Google Cloud Console. |
| Google báo `403: access_denied` ("Ứng dụng chưa được xác minh") | Mở **Google Auth Platform → Audience → Test users**, bấm **+ Add users** để thêm địa chỉ Gmail đang đăng nhập thử. |
| Không thấy nút **External** như hướng dẫn cũ | Google đã đổi sang **Google Auth Platform**: với project mới mở **Overview → Get started**; project đã tạo thì chỉnh trong mục **Audience**. |
| `POST /api/sync/google` trả `502 LOI_GOOGLE` | Kiểm tra `GOOGLE_SYNC_ENABLED=true`, kết nối mạng tới Google, và tài khoản đã ở danh sách Test users trên Cloud Console chưa. |
| Frontend báo lỗi CORS | Kiểm tra `CORS_ORIGINS` trong `.env` backend có chứa đúng origin frontend (VD: `http://localhost:5173`, `http://localhost:5175` khi chạy `e2e:live`). |
| `POST /api/auth/register` trả `400` với email `.test` | Pydantic `EmailStr` từ chối TLD đặc biệt `.test`; hãy dùng email hợp lệ như `@example.com` hoặc Gmail thật. |
| Frontend vẫn hiện "Dữ liệu mẫu" | Kiểm tra `frontend/.env.local` có `VITE_DATA_SOURCE=api` chưa, rồi khởi động lại `npm run dev`. |
| Docker báo cổng `55432` đã được dùng | Đổi cả `POSTGRES_PORT` và cổng trong `DATABASE_URL` sang cùng một số, rồi chạy lại `docker compose up -d --wait db`. |
| PostgreSQL báo sai mật khẩu | Kiểm tra hai chỗ điền mật khẩu trong `.env`. Đừng xóa volume nếu còn dữ liệu cần giữ. |
| Test backend báo `StarletteDeprecationWarning` | Đây chỉ là cảnh báo tương thích sẵn có giữa `starlette.testclient` và `httpx`, không phải lỗi. |
