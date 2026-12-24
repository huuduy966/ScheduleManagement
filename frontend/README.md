# Astral · Giao diện lịch

Mở PowerShell ở thư mục gốc của repo. Máy thử dùng Node 24.19.0 và npm 12.2.0.

```powershell
cd frontend
npm ci
npm run dev
```

Vào http://localhost:5173. Cổng 5173 cần trống. Chưa cần chạy FastAPI, tạo database hay sao chép file môi trường. Nếu đã có `.env.local` thì để `VITE_DATA_SOURCE=mock`. Khóa và mật khẩu không được đặt trong biến `VITE_`.

## Thử lịch trong một phút

Mở lịch ở chế độ Tuần rồi bỏ chọn **Nhóm SOA**. Cuộc họp lúc 14 giờ sẽ biến mất ở cả lưới lẫn mục sắp diễn ra. Chọn lại nhóm, bấm vào cuộc họp để xem giờ. Thử thu gọn thanh bên rồi tải lại trang. Trên điện thoại, nút cạnh tiêu đề tháng sẽ mở thanh bên.

Để tiện so ảnh Astral, bản FE-3 dùng tuần 14–20/12/2026 của tài khoản mẫu 101. **Hôm nay** đưa về 16/12 lúc 13:25. Chỉ tuần này có dữ liệu. Tìm kiếm chỉ xét các lịch mẫu đang bật. Ngày và Tháng giúp thử điều hướng. Cặp trùng thứ Ba đã được xếp sẵn. Thuật toán xử lý lịch bất kỳ, tạo, sửa và kéo thả thuộc các đợt sau. Các nút đang chờ chức năng sẽ báo rõ khi bấm. Bản này chưa gửi yêu cầu tới API.

## Muốn sửa một chỗ thì mở tệp nào?

| Cần thay | Mở trong `src/` |
|---|---|
| Nền bên trái và nút Tạo mới | `styles/themes/light.css` hoặc `dark.css`, tìm `--bg-sidebar` và `--color-primary` |
| Bo góc thẻ, chiều cao mỗi giờ | `styles/dimensions.css`, sửa `--radius-event` và `--hour-height` |
| Tốc độ đóng mở thanh bên | `styles/motion.css`, sửa `--duration-sidebar` |
| Bầu trời và lời chào | `components/astral/AstralSky/` |
| Vị trí nút, hồ sơ, bộ lọc | `components/layout/Toolbar.tsx`, `Sidebar.tsx` và các tệp CSS cùng thư mục |
| Ngày được chọn và chế độ xem | `features/calendar/useCalendar.ts` |
| Thẻ và lưới giờ | `features/calendar/SampleGrid.tsx` và `grid.module.css` |
| Nội dung tuần mẫu và màu theo mã nhóm | `mocks/fixtures.ts`, `features/calendar/colors.css` |

Đổi màu trong `src/styles/themes/light.css` và `dark.css`, chỉnh font trong `typography.css`, kích thước ở `dimensions.css` và thời lượng tại `motion.css`. Font Be Vietnam Pro lấy từ gói @fontsource (OFL), Vite đóng gói cục bộ.

Trước khi gửi code, chạy `npm run check`, `npm test` và `npm run build`. Dùng `npm run preview` để kiểm tra bản build. Tắt máy chủ trước khi chạy `npm run e2e`. Playwright dùng Edge trên Windows, Chromium trên máy khác. Có thể đặt PLAYWRIGHT_CHANNEL cho trình duyệt đã cài.

Máy chưa có Chromium có thể chạy `npx playwright install chromium`. Để kiểm tra riêng đường dẫn nội bộ trên bản build, sau khi build xong chạy trong PowerShell

```powershell
& {
  $previous = $env:TEST_BUILD
  $env:TEST_BUILD = "1"
  try { npm run e2e -- --grep F2.1 } finally { $env:TEST_BUILD = $previous }
}
```

## Thử nhanh trước khi đưa vào màn hình

Mở [trang thử](http://localhost:5173/design-system) khi chạy dev. Gõ tiếng Việt, để trống rồi bấm Lưu, đổi trạng thái tải, thử Tab và Esc trong hộp thoại. Trang này chỉ có ở bản dev. Xem ví dụ chạy được trong `src/pages/DesignSystemPage.tsx` và `ExampleForm.tsx`.

Các điều khiển nằm trong `src/components/ui`. Lấy nút và ô nhập từ `Controls.tsx`, hộp thoại và thông báo từ `Feedback.tsx`. Ví dụ dưới đây dùng các biến của màn hình đang viết.

```tsx
<Button primary loading={pending} type="submit">Lưu</Button>
<IconButton label="Đóng" onClick={close}><X size={18}/></IconButton>
<Input label="Tiêu đề" value={title} onChange={e=>setTitle(e.target.value)} error={error}/>
<Select label="Lịch"><option>Cá nhân</option></Select>
<Checkbox label="Cả ngày" checked={allDay} onChange={e=>setAllDay(e.target.checked)}/>
<SegmentedControl label="Kỳ" options={views} value={view} onChange={setView}/>
{open && <Dialog label="Chỉnh sửa" onClose={close}>{form}</Dialog>}
<Popover label="Chi tiết">14:00 – 15:00</Popover>
<LoadState state="Lỗi mạng" retry={reload}/>
{saved && <Toast message="Đã lưu"/>}
```

IconButton đã có Tooltip. Đặt `data-initial` vào ô muốn nhận con trỏ đầu tiên trong Dialog. Lỗi nhập liệu nên hiện dưới ô nhập để người dùng còn đọc được khi thông báo biến mất.
