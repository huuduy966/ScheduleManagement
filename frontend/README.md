# Astral · Giao diện lịch

Dùng Node 24 và npm 12. Mở PowerShell ở thư mục frontend, chạy `npm ci` rồi `npm run dev`. Trang mẫu ở http://localhost:5173. Chưa cần FastAPI.

Đổi màu trong `src/styles/themes/light.css` và `dark.css`, chỉnh font trong `typography.css`, kích thước ở `dimensions.css` và thời lượng tại `motion.css`. Font Be Vietnam Pro lấy từ gói @fontsource (OFL), Vite đóng gói cục bộ.

Trước khi gửi code, chạy `npm run check`, `npm test` và `npm run build`. Dùng `npm run preview` để kiểm tra bản build. Tắt máy chủ trước khi chạy `npm run e2e`. Playwright dùng Edge trên Windows, Chromium trên máy khác. Có thể đặt PLAYWRIGHT_CHANNEL cho trình duyệt đã cài.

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
