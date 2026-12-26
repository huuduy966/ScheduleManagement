# Kế hoạch và công cụ kiểm thử SOA

## Mục tiêu và phạm vi

Xác minh các luồng đăng ký, đăng nhập, duy trì phiên, lịch cá nhân, ghi chú, quản lý nhóm và đồng bộ Google Calendar của Schedule Management. API dùng tiền tố `/api`. Kiểm tra mã HTTP, dữ liệu trả về, `maLoi` trong Problem Details và quyền truy cập theo vai trò. Dùng mã ca trong [bộ test case](TEST-CASES.md) để đối chiếu kết quả.

| Công cụ | Phạm vi | Đầu ra |
| --- | --- | --- |
| Postman Collection Runner hoặc Newman | Kiểm thử hộp đen qua HTTP với FastAPI và PostgreSQL thật. Chạy các luồng chính, lỗi dữ liệu và phân quyền. | Kết quả theo từng request; Newman xuất JUnit XML. |
| Pytest | Unit test, kiểm thử tích hợp FastAPI/PostgreSQL, kiểm tra hợp đồng API, giao dịch và mô phỏng Google. Dùng bộ test Python sẵn có trong `backend/tests`. | Số test đạt, lỗi/skip/cảnh báo và JUnit XML. |
| Thủ công | Popup cấp quyền Google, đồng bộ trên lịch thử và thao tác F5/đăng xuất trên trình duyệt. | Trạng thái từng ca, ảnh hoặc ghi chú tái hiện đã che thông tin nhạy cảm. |

Pytest là lựa chọn tự động hóa của dự án FastAPI. JUnit XML giúp nhập kết quả vào công cụ báo cáo hỗ trợ định dạng xUnit. Các ca Google thật chạy thủ công khi có tài khoản thử. Kiểm thử tải và đa trình duyệt nằm ngoài phạm vi đợt này.

## Thứ tự thực hiện

| Bước | Người thực hiện | Việc cần làm | Điều kiện hoàn tất |
| --- | --- | --- | --- |
| 1. Chuẩn bị | Người phụ trách QA | Ghi commit đang kiểm thử, tạo PostgreSQL QA, chạy migration và kiểm tra `/health`. | PostgreSQL `healthy`, Alembic ở `head`, `/health` trả `200`. |
| 2. Kiểm thử tự động | Người phụ trách QA | Chạy toàn bộ Pytest và Postman theo thứ tự trong từng bộ. Lưu hai báo cáo JUnit. | Các ca tự động đều đạt. Ghi rõ các ca bị bỏ qua, bị chặn hoặc chưa chạy. |
| 3. Kiểm thử thủ công | Người có tài khoản Google thử được cấp quyền | Chạy ca UI và OAuth trong bộ test case bằng tài khoản, lịch và dữ liệu thử. | Ghi kết quả từng ca, xác minh thay đổi trên cả giao diện SOA và lịch thử khi đồng bộ. |
| 4. Báo lỗi và kiểm thử lại | QA và người phụ trách tính năng | Ghi mã ca, commit, môi trường, bước tái hiện, kết quả mong đợi, kết quả thực tế và bằng chứng. Sau sửa, chạy lại ca lỗi và ca liên quan. | Các ca P0 thuộc phạm vi nghiệm thu đều đạt và không còn lỗi chặn luồng chính hoặc lỗi phân quyền. |

P0 là ca chặn nghiệm thu, chẳng hạn xác thực, phân quyền và thao tác chính. P1 bao gồm dữ liệu biên, thông báo lỗi và các luồng bổ sung. Với ca thủ công thiếu cấu hình hoặc quyền truy cập, ghi `Blocked` kèm điều kiện còn thiếu. Dùng `Not run` cho ca chưa chạy và `Fail` khi kết quả thực tế sai kỳ vọng.

## Chuẩn bị môi trường trên Windows

Mở Docker Desktop. Dùng PowerShell tại thư mục gốc của repo. Cần Python 3.12 trở lên, Docker Compose và Node.js/npm nếu chạy Newman. Cài dependencies khi chưa có môi trường ảo hoặc khi `requirements.txt` thay đổi.

```powershell
python -m venv backend\.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

Chạy script chuẩn bị môi trường trong cửa sổ PowerShell dùng cho Pytest hoặc Uvicorn. Nếu mở cửa sổ thứ hai, chạy script ở cửa sổ đó để nạp các biến môi trường của phiên.

```powershell
& .\docs\kiem-thu\Set-TestEnvironment.ps1
```

Script dùng Compose project `soa-qa`, PostgreSQL 16 trên `127.0.0.1:25432`, database `schedule_qa_acceptance` và volume riêng. Nó đặt biến môi trường cho phiên PowerShell, tạo khóa JWT tạm và chạy `alembic upgrade head`. Giữ backend QA tại `127.0.0.1:18081` để Collection sử dụng URL mặc định. Chạy lệnh ở thư mục gốc để kiểm tra container bằng `docker compose -p soa-qa ps db`.

Pytest dùng dữ liệu riêng và rollback giao dịch trong các ca HTTP tích hợp. Postman ghi qua API thật, tạo hai email `@test.example` mới mỗi lượt, rồi xóa sự kiện, ghi chú và nhóm đã tạo khi kết thúc luồng. Hai tài khoản thử còn trong DB QA vì API hiện tại không có thao tác xóa tài khoản. Nếu dừng giữa chừng, lần chạy sau sinh email khác và các bản ghi dở dang vẫn nằm trong DB QA.

### Chạy Pytest

FastAPI `TestClient` chạy ứng dụng trong tiến trình Pytest. Sau khi script chuẩn bị môi trường hoàn tất, chạy từ thư mục gốc:

```powershell
New-Item -ItemType Directory -Path .\evidence -Force | Out-Null
Push-Location .\backend
try {
    .\.venv\Scripts\python.exe -m pytest -q --junitxml ..\evidence\pytest.xml
} finally {
    Pop-Location
}
```

Có thể chạy theo module bằng `-q tests/test_auth.py`, `-q tests/test_groups.py` hoặc `-q tests/test_sync.py` trong `backend`. Mã thoát `0` là đạt. Báo cáo có `failures`, `errors` hoặc `skipped` cần được đối chiếu với đầu ra CLI trước khi ghi kết quả nghiệm thu.

### Chạy Postman hoặc Newman

Trong cửa sổ PowerShell đã chạy script chuẩn bị môi trường, khởi động backend QA:

```powershell
Set-Location .\backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 18081
```

Kiểm tra [QA Health](http://127.0.0.1:18081/health) trả `{"status":"ok"}`. Giữ cửa sổ Uvicorn mở khi chạy Collection.

1. Trong Postman, chọn **Import** và nhập [Collection](SOA.postman_collection.json) cùng [Environment](SOA-QA.postman_environment.json).
2. Chọn environment **SOA QA** và kiểm tra `baseUrl` là `http://127.0.0.1:18081`.
3. Vào Collection **SOA · Kiểm thử API Schedule Management**, chọn **Run collection**, giữ tất cả thư mục theo thứ tự, đặt **Iterations** bằng `1`, rồi bấm **Run**. Request `SYS-01` tạo email thử, các request tiếp theo dùng token và ID của cùng lượt chạy.
4. Đọc số request và assertion đạt/lỗi trong kết quả. Khi sửa xong lỗi, chạy lại cả Collection để tạo một bộ dữ liệu mới.

Để xuất JUnit XML, dùng một cửa sổ PowerShell khác ở thư mục gốc của repo:

```powershell
New-Item -ItemType Directory -Path .\evidence -Force | Out-Null
npx.cmd --yes newman@6.2.2 run .\docs\kiem-thu\SOA.postman_collection.json `
    -e .\docs\kiem-thu\SOA-QA.postman_environment.json `
    --bail failure --timeout-request 5000 --reporters cli,junit `
    --reporter-junit-export .\evidence\newman.xml
```

Nếu một assertion thất bại, lệnh Newman dừng tại request đó. Dùng mã ca trong output để tra bảng test case. Thư mục `evidence/` đã được Git bỏ qua. Che token, mật khẩu và thông tin tài khoản trước khi chia sẻ log lỗi.

### Chạy lại ca giữ phiên trên trình duyệt

Khi API QA đang chạy và đã cài dependencies frontend theo hướng dẫn trong README gốc, chạy lệnh sau tại `frontend`. Playwright tự mở frontend kiểm thử trên cổng `5175`.

```powershell
$env:VITE_API_BASE_URL = 'http://127.0.0.1:18081/api'
npm.cmd run e2e:live -- stability.spec.ts --grep 'F5 giữ phiên trên'
```

Khi kết thúc phiên QA, dừng Uvicorn với **Ctrl+C**. Trong cửa sổ đã nạp cấu hình QA, về thư mục gốc và chạy `docker compose -p soa-qa stop db` để dừng PostgreSQL QA và giữ dữ liệu phục vụ lần kiểm thử sau.

## Kết quả kiểm thử ngày 26/12/2026 trên commit `4956ccb`

| Bộ kiểm thử | Kết quả thực tế | Bằng chứng |
| --- | --- | --- |
| Pytest trên PostgreSQL 16, migration `d746bc2e1420` | 159 đạt, 0 lỗi, 0 bỏ qua. Có một cảnh báo deprecation từ Starlette TestClient. | `evidence/chuong-5/pytest.xml` |
| Newman 6.2.2 với API QA | 43 request và 86/86 assertion đạt. | `evidence/chuong-5/newman.xml` |
| Playwright trên Edge với API QA | 20/20 ca đạt, gồm giữ phiên khi F5 và xóa phiên khi đăng xuất (`UI-01`). | `evidence/chuong-5/playwright.xml` |
| Google Calendar thật | Liên kết thành công. `DayLen` đẩy 1 sự kiện và `KeoVe` kéo 1 sự kiện, mỗi lượt có 0 lỗi. Đã đối chiếu tiêu đề, mô tả và giờ ở hệ thống đích. Ca hủy cấp quyền được kiểm tra bằng mô phỏng. | `evidence/chuong-5/google-live.json` |
| Đo tải đọc trên localhost | 720 request ở các mức 1, 5 và 20 client đồng thời, 0 lỗi. Ở mức 20 client, p95 đạt 202,50 ms và thông lượng là 124,69 request/giây. | `evidence/chuong-5/performance.json` |

Các đường dẫn trong `evidence/` tham chiếu đến báo cáo gốc lưu trên máy chạy kiểm thử. Có thể tạo báo cáo kiểm thử tự động mới bằng các lệnh ở trên.
