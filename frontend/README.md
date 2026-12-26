# Astral · Giao diện lịch

Mở PowerShell ở thư mục gốc của repo. Máy thử dùng Node 24.19.0 và npm 12.2.0.

```powershell
cd frontend
npm ci
npm run dev
```

Vào http://localhost:5173. Cổng 5173 cần trống. Chưa cần chạy FastAPI, tạo database hay sao chép file môi trường. Nếu đã có `.env.local` thì để `VITE_DATA_SOURCE=mock`. Khóa và mật khẩu không được đặt trong biến `VITE_`.

## Thử lịch trong một phút

Lịch mở ở ngày hiện tại theo giờ Việt Nam. Bạn có thể bấm **Tạo mới**, nhấn phím **N** hoặc chọn một ô trên lưới giờ. Nhập tiêu đề và giờ rồi bấm **Lưu**. Nếu muốn thêm mô tả hay chọn lịch nhóm, bấm **Thêm chi tiết**. Bấm vào một thẻ để xem, sửa hoặc xóa.

Giao diện hỗ trợ **hai chế độ dữ liệu**:
- **Dữ liệu mẫu (`VITE_DATA_SOURCE=mock`, mặc định):** chạy ngay không cần backend, dữ liệu nằm trong bộ nhớ (**tải lại trang sẽ đặt lại dữ liệu**). Không dùng mật khẩu thật.
- Chế độ **FastAPI** (`VITE_DATA_SOURCE=api`) có lớp dịch vụ cho 27 thao tác. Bộ thử tích hợp dùng FastAPI và PostgreSQL riêng. Bước cấp quyền Google và kết quả đồng bộ thành công còn dùng mô phỏng, cần tài khoản và lịch thử được phép để xác nhận với Google thật.

## Chạy với FastAPI thật (FE-7)

Khi backend (`backend/`) đang chạy ở `http://127.0.0.1:8000` (đã có `JWT_SECRET_KEY` và PostgreSQL), tạo `frontend/.env.local` (không commit vào Git):

```env
VITE_DATA_SOURCE=api
VITE_API_BASE_URL=http://127.0.0.1:8000/api
```

Rồi chạy `npm run dev` tại `frontend/`. Ứng dụng mở ở `/login`, không tự đăng nhập tài khoản mẫu `101`, không hiển thị nhãn dữ liệu mẫu và không tự rơi về mock khi lỗi mạng. `accessToken` giữ trong bộ nhớ, `refreshToken` lưu ở `sessionStorage` để tự khôi phục phiên khi bấm `F5` trong cùng tab (tự xóa khi đóng tab hoặc đăng xuất; khởi động lại backend cũng cần đăng nhập lại).

- **Google Calendar** mở popup từ `/profile` hoặc `/sync`. Giữ nguyên tab gốc. Với callback backend, đặt `GOOGLE_FRONTEND_ORIGIN` đúng origin của tab này (mặc định `http://localhost:5173`). Trang `/oauth/google/complete` chuyển kết quả qua BroadcastChannel. Với callback frontend tại `/sync` hoặc `/profile`, tab gốc đổi mã một lần. Cả hai luồng đều tự đóng popup sau khi nhận kết quả, kiểm tra hồ sơ trước khi báo thành công và chỉ đồng bộ khi người dùng yêu cầu. Nếu popup bị chặn, dùng liên kết dự phòng.
- **Khi chưa rõ kết quả tạo nhóm hay ghi chú**, dùng **Kiểm tra lại** để đọc lại dữ liệu. Nếu máy chủ đã xác nhận lưu nhóm nhưng tải danh sách lỗi, ứng dụng chỉ thử lại thao tác đọc. Đối chiếu theo ID mới và nội dung là biện pháp phía giao diện. Hai người tạo cùng nội dung đồng thời vẫn cần cơ chế định danh yêu cầu ở máy chủ để phân biệt tuyệt đối.
- **Ghi chú** tra cứu sự kiện cá nhân ngoài khoảng 180 ngày theo ID. Có thể chọn tháng cụ thể cho sự kiện nhóm. API-09 hiện cần một lần đọc cho mỗi sự kiện nhóm. `src/features/notes/loadNotes.ts` giới hạn bốn yêu cầu song song và ngừng xếp đợt mới khi đổi kỳ. Khi lưu thành công, dùng DTO vừa nhận để cập nhật danh sách.
- **Kiểm thử tích hợp có ghi dữ liệu**. Dùng PostgreSQL thử riêng với tên kết thúc bằng `_acceptance`, FastAPI ở cổng `8000` hoặc đặt `VITE_API_BASE_URL` trỏ đến backend thử có hậu tố `/api`. Cấu hình CORS cho `http://localhost:5175`. Bộ thử tạo tài khoản cùng lịch mẫu, nên dùng DB tạm có thể hủy sau khi chạy.

```powershell
npm run e2e:live
```

## Thử các trang FE-6

- Lần đầu mở lịch dùng tài khoản 101. Bấm tên ở cuối thanh bên để mở hồ sơ. Sau khi đăng xuất, mở lại một trang như `/notes`, đăng nhập bằng `101@example.test` và `Astral123` để trở về trang đó. Dùng 102, 103 hoặc 104 thay cho 101 để thử các vai trò khác. Tài khoản đăng ký chỉ tồn tại trong lần mở trang này.
- Vào `/groups/10` bằng 101. Tắt lịch chung rồi đổi sang 102 và 103 trong Cài đặt của lịch. Chỉ 102 còn thấy “Họp nhóm SOA”. Gỡ 102 để thử mất quyền. Danh sách nhóm quyết định bộ lọc và các lựa chọn khi tạo sự kiện.
- Vào `/notes` để viết ghi chú cá nhân, gắn một sự kiện hoặc viết cho nhóm mình quản lý. Tìm theo nội dung hoặc tên sự kiện. Người đọc ghi chú nhóm chỉ sửa được khi là trưởng nhóm.
- Mở `/profile` hoặc `/sync` để mô phỏng cấp quyền. Ở lần đồng bộ đầu có ít nhất ba sự kiện chờ, mẫu giữ lại một lỗi và một sự kiện chờ đối soát. Thử lại để đồng bộ phần còn lại. Số kéo về bằng 0 vì mẫu không có lịch từ xa.
- Đổi bố cục, màu quỹ đạo và hiệu ứng vào trang trong `src/components/layout/workspace.module.css`. Thời lượng dùng các biến trong `src/styles/motion.css`. Chạy riêng bằng `npm run e2e -- account.spec notes.spec groups.spec sync.spec`.

Để thử chéo F6.7, một thành viên khác có thể dùng `NoteEditor.tsx` làm ví dụ, tự ghép form với Button, Input, Dialog và Toast trong `src/components/ui`, kiểm tra bàn phím và màn hẹp, rồi ghi tên, diff và nhận xét vào phiếu nghiệm thu.

## Điều khiển bằng bàn phím

Nhấn `?` hoặc mở **Cài đặt → Phím tắt**. Dùng `N` để tạo, `/` để tìm, `T` để về hôm nay, `D W M` để đổi Ngày, Tuần, Tháng. Phím trái và phải chuyển kỳ. Khi focus ở ngày trong lịch nhỏ, trái và phải chuyển ngày, lên và xuống chuyển tuần. Dùng `Ctrl + \` để bật hoặc tắt thanh bên. Esc đóng lớp đang mở.

Các phím lịch nhường quyền cho ô nhập, bộ gõ và hộp thoại. Khi thêm lệnh, cập nhật `useCalendarShortcuts.ts` và bảng trong `ShortcutHelp.tsx` tại `src/features/calendar/`. Hiệu ứng từng dòng dùng `--duration-detail` và `--ease-calendar` trong `src/styles/motion.css`.

- Muốn xem đúng tuần Astral, bấm bánh răng cạnh tên ở cuối thanh bên rồi chọn **Mở tuần mẫu 14–20/12/2026**. Nút **Hôm nay** đưa bạn về ngày thực. Chỉ bài kiểm thử ảnh cố định đồng hồ lúc 13:25.
- Thử **Kỳ trước** từ tuần mẫu để xem ngày 09/12 có năm lịch trùng, một ca trực qua đêm và hai lịch ngoài giờ. Chuyển sang **Tháng** để thử nút **+n** và lịch nghỉ kéo dài từ 31/12 tới hết 01/01.
- Để thử quyền, vào **Cài đặt** bằng tài khoản 101, tắt lịch chung nhóm SOA rồi chọn 102 và bấm **Áp dụng**. Trong tuần mẫu, 102 vẫn thấy “Họp nhóm SOA” vì đã được chọn. Đổi sang 103 để kiểm tra lại. Với 101, bấm thẻ họp rồi **Người xem** để thay danh sách. Tài khoản 104 quản lý nhóm HSK và không thuộc nhóm SOA.
- Trên điện thoại, mở thanh bên bằng nút cạnh tên tháng. Trong Ngày và Tuần, cuộn lên hoặc xuống để xem đủ 24 giờ. Khi dùng bàn phím, Tab tới ô giờ rồi dùng mũi tên lên/xuống và Enter. Tìm kiếm chỉ xét kỳ đang xem và các lịch đang bật.

Giờ nhập trên lưới luôn theo GMT+7. Tên múi giờ lưu kèm sự kiện có tác dụng khi tính khoảng cho lịch cả ngày. Trình duyệt quyết định cách hiển thị ô nhập ngày và giờ.

## Thử kéo thả trong Ngày và Tuần

- Kéo giữa thẻ để dời giờ hoặc đổi ngày trong cùng lịch. Kéo mép trên hoặc dưới để đổi một mốc. Nhấn Esc trước khi thả để hủy mà không ghi dữ liệu.
- Khi đã lưu, bấm **Hoàn tác** trên thông báo trong 4,4 giây hoặc dùng **Ctrl+Z** (macOS dùng **Cmd+Z**). Phím tắt vẫn dùng được khi thông báo đã ẩn, cho lần kéo vừa lưu. Đổi kỳ, bộ lọc, tài khoản, mở form hoặc bắt đầu kéo tiếp sẽ bỏ lượt hoàn tác cũ. Xóa chỉ có bước xác nhận.
- Kéo trên vùng trống theo cả hai hướng để mở form với khoảng đã chọn. Kéo ngang trên hàng **Cả ngày** để chọn nhiều ngày. Chỉ tạo sau khi bấm **Lưu**.
- Trên màn hình cảm ứng, vuốt để cuộn hoặc giữ khoảng 350 ms rồi kéo. Đưa con trỏ sát mép để tự cuộn. Với chuột, di chuyển dưới 6 px vẫn là click.
- Bước kéo là 15 phút. Dời thẻ giữ nguyên thời lượng, kể cả thẻ 10 phút hoặc qua đêm. Để nhập chính xác từng phút, mở thẻ rồi chọn **Chỉnh sửa**. Thẻ chỉ xem, thẻ cả ngày và nút gom nhiều lịch không có tay kéo.

## Thử chuyển cảnh Astral

Mở Tuần, chọn ngày có sự kiện rồi chuyển Ngày → Tháng → Tuần. Bấm đổi hướng ngay khi thẻ còn di chuyển. Lưới nhận thao tác ở vị trí đích, còn lớp chuyển cảnh chỉ để hiển thị. Khi đổi Ngày ↔ Tuần, lịch giữ vùng giờ đang xem. Bấm thẻ sát cạnh phải để xem hộp chi tiết tự chọn phía còn trống.

Thử nút mặt trăng ở góc phải rồi bật giảm chuyển động của hệ điều hành. Trình duyệt hỗ trợ View Transitions sẽ mở vòng tròn từ nút đổi theme. Khi giảm chuyển động hoặc thiếu hỗ trợ, màu đổi ngay. Quỹ đạo đánh dấu ngày chọn, sao chổi chỉ giờ hiện tại và cung nhỏ trên thẻ đánh dấu lịch kế tiếp trong ngày sau khi lọc.

Để thử đổi tốc độ ngay lúc bảo vệ, sửa `--duration-week-month` trong `src/styles/motion.css` từ `475ms` sang `800ms`, sau đó chuyển Tuần ↔ Tháng. Đặt `0ms` để bỏ riêng hiệu ứng đó. Web Animations đọc các biến khi bắt đầu mỗi lần đổi, CSS phụ trách hiệu ứng trang trí.

## Muốn sửa một chỗ thì mở tệp nào?

| Cần thay | Mở trong `src/` |
|---|---|
| Nền bên trái và nút Tạo mới | `styles/themes/light.css` hoặc `dark.css`, tìm `--bg-sidebar` và `--color-primary` |
| Bo góc thẻ, chiều cao mỗi giờ | `styles/dimensions.css`, sửa `--radius-event` và `--hour-height` |
| Tốc độ đóng mở thanh bên | `styles/motion.css`, sửa `--duration-sidebar` |
| Thời lượng, đường cong, đọc biến cho Web Animations | `styles/motion.css`, `styles/motion.ts` |
| Ghép thẻ theo mã sự kiện và ngày của đoạn, hủy chuyển cảnh | `features/calendar/calendarMotion.ts` và `flight.module.css` |
| Quỹ đạo, sao chổi, cung lịch kế tiếp | `components/astral/CalendarSky.tsx` và `calendarSky.module.css` |
| Nhật thực đổi theme và vị trí hộp chi tiết | `hooks/useTheme.ts`, `components/ui/dialogMotion.ts` |
| Bầu trời và lời chào | `components/astral/AstralSky/` |
| Vị trí nút, hồ sơ, bộ lọc | `components/layout/Toolbar.tsx`, `Sidebar.tsx` và các tệp CSS cùng thư mục |
| Ngày được chọn và chế độ xem | `features/calendar/useCalendar.ts` |
| Thẻ và lưới giờ | `features/calendar/CalendarGrid.tsx` và `grid.module.css` |
| Ngưỡng kéo, bước phút, tính khoảng và hai mép | `features/calendar/drag.ts` |
| Bắt con trỏ, tự cuộn, hủy và lưu khi thả | `features/calendar/useEventDrag.ts` |
| Ghi giờ, kiểm tra trước khi hoàn tác và đối chiếu sau mất mạng | `features/calendar/useTimeChange.ts` |
| Nút Hoàn tác, thời gian hiển thị và hiệu ứng thông báo | `components/ui/Feedback.tsx`, `ui.module.css` và `--duration-notice` ở `styles/motion.css` |
| Thời gian đặt thẻ | `styles/motion.css`, sửa `--duration-drop` |
| Tính ngày, chia thẻ qua đêm, xếp làn | `features/calendar/calendarDates.ts` và `calendarLayout.ts` |
| Tạo, sửa, xóa, chọn người xem | `features/events/EventForm.tsx`, `EventDetails.tsx`, `ViewerPicker.tsx` |
| Cách tạo dữ liệu gửi đi và mô phỏng API | `features/events/eventMapper.ts`, `services/eventService.ts`, `mocks/eventService.ts` |
| Lớp HTTP (`fetch`), single-flight refresh và bảng mã lỗi 2.3.2 | `services/http.ts`, `services/index.ts` |
| Phiên đăng nhập, chuyển đổi nguồn `mock`/`api` | `features/auth/SessionProvider.tsx` |
| Quản lý nhóm, ghi chú, hồ sơ và đồng bộ Google | `pages/GroupsPage.tsx`, `pages/NotesPage.tsx`, `features/sync/SyncPanel.tsx` |
| Nội dung tuần mẫu và màu theo mã nhóm | `mocks/fixtures.ts`, `features/calendar/colors.css` |

Đổi màu trong `src/styles/themes/light.css` và `dark.css`, chỉnh font trong `typography.css`, kích thước ở `dimensions.css` và thời lượng tại `motion.css`. Font Be Vietnam Pro lấy từ gói @fontsource (OFL), Vite đóng gói cục bộ.

Trước khi gửi code, chạy `npm run check`, `npm test` và `npm run build`. Dùng `npm run preview` để kiểm tra bản build. Khi chạy `npm run e2e`, để trống cổng 5174. Có thể giữ phiên dev ở 5173. Khi thử bản build, để Playwright tự mở cổng 4173. Playwright dùng Edge trên Windows, Chromium trên máy khác. Có thể đặt PLAYWRIGHT_CHANNEL cho trình duyệt đã cài.

Máy chưa có Chromium có thể chạy `npx playwright install chromium`. Để kiểm tra riêng đường dẫn nội bộ trên bản build, sau khi build xong chạy trong PowerShell

```powershell
& {
  $previous = $env:TEST_BUILD
  $env:TEST_BUILD = "1"
  try { npm run e2e -- --grep F2.1 } finally { $env:TEST_BUILD = $previous }
}
```

Để chạy riêng phần chuyển cảnh, dùng `npm run e2e -- e2e/motion.spec.ts`. Biến `ASTRAL_PROOF` chỉ định thư mục lưu ảnh. Mặc định tắt video, chỉ bật khi đặt riêng `ASTRAL_VIDEO=1`.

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
