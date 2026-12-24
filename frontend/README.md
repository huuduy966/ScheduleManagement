# Astral · Giao diện lịch

Dùng Node 24 và npm 12. Mở PowerShell ở thư mục frontend, chạy `npm ci` rồi `npm run dev`. Trang mẫu ở http://localhost:5173. Chưa cần FastAPI.

Đổi màu trong `src/styles/themes/light.css` và `dark.css`, chỉnh font trong `typography.css`, kích thước ở `dimensions.css` và thời lượng tại `motion.css`. Font Be Vietnam Pro lấy từ gói @fontsource (OFL), Vite đóng gói cục bộ.

Trước khi gửi code, chạy `npm run check`, `npm test` và `npm run build`. Dùng `npm run preview` để kiểm tra bản build. Tắt máy chủ trước khi chạy `npm run e2e`. Playwright dùng Edge trên Windows, Chromium trên máy khác. Có thể đặt PLAYWRIGHT_CHANNEL cho trình duyệt đã cài.
