# AI Configuration Center trên Management Web

**Cấu hình** (`/settings`) là khu vực chung; **Quản lý kết nối AI** (`/settings/ai`) là mục con chỉ dành cho Admin. Giữ sidebar/header và nhận diện hiện tại. Đúng ba tab: Nhà cung cấp, Model theo chức năng, Vận hành & lịch sử.

## Trạng thái và lưu

- Active configuration do backend trả; draft chỉ nằm trong React state và được giữ khi chuyển tab. Drawer Áp dụng chỉ sửa draft; Lưu thay đổi mới gửi PUT toàn bộ và kích hoạt nguyên tử. Không có mock/fallback thành công trong production.
- Dirty state so sánh payload không bí mật; validate policy, catalog, tuyến/model, khả năng audio và provider có key. Nút lưu disabled nếu không dirty/invalid/loading. Lỗi API/409 giữ draft; Tải lại xác nhận bỏ. RouterProvider của thư viện React Router đang có cho phép useBlocker chặn mất bản nháp khi đổi route/back/forward; beforeunload bảo vệ refresh/đóng tab.
- Credential modal gửi endpoint riêng và ghi rõ có hiệu lực ngay. Key chỉ ở memory của modal; đóng/lưu thành công sẽ unmount và xóa state. Chỉ hiện/ẩn key đang nhập, không yêu cầu backend trả key cũ. Cập nhật key refresh revision và metadata, giữ bản nháp không bí mật.

## Nhà cung cấp

Gemini/NVIDIA luôn có vị trí cấu hình. Nút Thêm nhà cung cấp có lựa chọn dịch vụ có sẵn và Nhà cung cấp tùy chỉnh. Dịch vụ có sẵn chỉ đổi draft; lưu cấu hình hoặc thiết lập key mới hoàn tất đăng ký. Nhà cung cấp tùy chỉnh nhập tên, base URL, API key và 1–100 mã model; lưu ngay bằng endpoint riêng, cập nhật revision và giữ các draft khác. Nút thêm luôn dùng được dù đã thêm đủ năm dịch vụ có sẵn. Switch provider chỉ đổi draft. Khi tắt, UI liệt kê chức năng bị ảnh hưởng, backend không cho kích hoạt nếu mất tuyến thay thế cho chức năng đang bật.

Thẻ gọn giữ tên/mô tả, switch, key đã che kèm badge, cập nhật cuối/người cập nhật, kết quả xác thực và chạy thử riêng, endpoint có thể xuống dòng, số model và chip model. Bốn nút có icon: key, xác thực, chạy thử và quản lý model. Nút +N mở toàn bộ model. Nút cấu hình ở đầu thẻ mở chi tiết (dịch vụ có sẵn) hoặc sửa tên/endpoint/model/key (dịch vụ tùy chỉnh). Lưới 3 cột trên laptop, 4 cột từ 1600px, 2 cột trên tablet và 1 cột trên điện thoại.

Nhà cung cấp tùy chỉnh dùng định danh `CUSTOM_<UUID>` do máy chủ sinh, không phụ thuộc tên hiển thị. Adapter OpenAI-compatible gọi GET `/models` và POST `/chat/completions` bằng Bearer key riêng. Có thể dùng nhiều nhà cung cấp tùy chỉnh trong model chính/dự phòng, bộ lọc, kiểm tra kết nối và trial. Adapter chỉ nhận text; Speaking yêu cầu audio nên không được gán adapter này. Key chỉ ở memory của form; đóng/lưu thành công sẽ xóa state. Form sửa để trống key sẽ giữ key cũ. Xung đột/validation giữ dữ liệu nhập và hiển thị lỗi, không báo thành công giả.

Ba trạng thái riêng: bật/tắt sử dụng; có/chưa có key; kết quả kiểm tra. Không dùng Đã kết nối chỉ vì có key. Cập nhật cuối/người cập nhật và last checks lấy dữ liệu thật, null hiển thị chưa có dữ liệu.

Kiểm tra xác thực dùng API danh mục, không inference; có thông báo riêng rằng chưa xác nhận quyền inference từng model. Riêng NVIDIA có catalog công khai: scope PUBLIC_CATALOG hiển thị Chưa xác minh key thay vì Thành công; cần chạy thử để kiểm tra quyền inference. Chạy thử model gửi văn bản ngắn bằng active key và có thể tính phí. Lưu kết quả với latency/time, lỗi dễ hiểu. Tối đa năm phép kiểm tra/Admin/phút ở backend, không chỉ khóa nút frontend.

Catalog là danh sách backend/đã khai báo; có thể thêm từ kết quả GET models đã lưu nhưng không tự gắn nhãn mọi model hỗ trợ media. Không hardcode model để trang trông có dữ liệu.

## Model theo chức năng

Sáu chức năng có caller thật: nhập đề, AI Tutor, Writing, Speaking, từ điển/từ vựng, Speaking tiếp nối. QUIZ cũ giữ trong contract nhưng chưa có caller nên không quảng bá. Toolbar tìm kiếm/lọc provider/trạng thái; bảng model chính/dự phòng, trạng thái cấu hình, tooltip ID dài và nút chỉnh sửa. Hàng gọn chỉ hiển thị model dự phòng đầu tiên; nút +N mở drawer xem/chỉnh toàn bộ chuỗi, giữ nguyên thứ tự và các tuyến còn lại.

Drawer 600px trên desktop, full screen mobile; header/footer cố định và body cuộn. Hỗ trợ 1–8 model, thêm/xóa/đổi thứ tự bằng nút lên/xuống. Yêu cầu lấy từ backend: Speaking cần audio + transcript; Writing có ảnh khi có Task 1; nhập đề caller hiện nhận text. Adapter không nhận audio không được thêm vào tuyến Speaking mới. Các routes kế thừa giữ để không tự thay hành vi cũ và được hiển thị cảnh báo.

Native datalist cho phép tìm kiếm/chọn model theo catalog API và nhập ID hợp lệ, không thêm thư viện combobox/drag-and-drop. Capabilities hiển thị là giới hạn của adapter, chưa xác nhận từng model. Chạy thử cấu hình dùng draft routes/policy và active key, dữ liệu tổng hợp text/JSON, trả model thực tế/fallback/latency; không dùng dữ liệu học viên, không xác minh rubric/media, không bịa token usage. Giới hạn 20 giây/call, 30 giây/chuỗi. Accordion nâng cao hiển thị policy thực tế; không thêm tham số mà backend/model chưa hỗ trợ.

## Vận hành & lịch sử

Policy form: timeout mỗi call hoặc kế thừa caller, ngân sách toàn chuỗi, retries, backoff và nhóm lỗi fallback. Các field có validation giới hạn; policy mới chỉ có hiệu lực sau Lưu thay đổi.

Audit table phân trang/đọc thật từ API, lọc query/from/to/actor/type/action phía backend. Drawer so sánh dữ liệu trước/sau; key changes chỉ hiển thị sự kiện cập nhật, không có key. Legacy audit không có structured details được ghi rõ không có diff; không dựng lại dữ liệu giả. Không có thao tác sửa/xóa audit.

## Mã nguồn và API

- `apps/management-web/src/pages/AiSettingsPage.tsx`: active/draft, dirty state, guard, atomic save.
- `components/settings/AiConfigurationPanels.tsx`: credentials, catalog, task drawer, probe và diff.
- `components/settings/AiProviderCards.tsx`: thẻ gọn, chi tiết và danh sách thêm nhà cung cấp.
- `components/settings/AiCustomProviderDialog.tsx`: thêm/sửa tên, endpoint, model và credential tùy chỉnh.
- `components/settings/AiOperationsPanel.tsx`: policy/audit form và filters.
- `components/settings/AiSettingsDialogs.tsx`: native dialog/focus + logo hiện có.
- `lib/aiSettings.ts`: TypeScript contract và apiFetch.
- `src/main.tsx`: RouterProvider hỗ trợ useBlocker; route cấu trúc giữ nguyên.
- `pages/SettingsPage.css`: token hiện có, breakpoint, drawer và form states.

GET/PUT `/admin/settings/ai`; PUT `/providers/{provider}/credential`; POST `/providers/{provider}/authenticate`; POST `/providers/custom`; PUT `/providers/{provider}/custom`; POST `/test`; POST `/trial`; GET `/history`; GET `/history/actors`, các path ngắn thuộc `/admin/settings/ai`. Backend cần V117–V120 + master key máy chủ đã có; không thêm VITE secret. Phải khởi động phiên bản backend mới để áp dụng V120 trước khi dùng form tùy chỉnh.

## Kiểm tra và rollout

Browser: `PLAYWRIGHT_MODULE=<module đã cài> node scripts/qa-ai-settings.mjs`. Test sử dụng Chrome profile riêng, fake sessions và intercept toàn bộ API/auth; không sửa dữ liệu thật. Kịch bản gồm 1920x1080, 1366x768, 1024x768, 390x844, thêm năm dịch vụ có sẵn, thêm/sửa nhà cung cấp tùy chỉnh, lỗi trùng tên giữ input, key không còn trong DOM sau lưu, chọn model tùy chỉnh trong drawer, giữ draft khác, lưới 4 cột, hộp thoại không tràn ngang, hàng model cao tối đa 90px, mở chuỗi dự phòng qua +N, save/conflict/guard/audit và role Teacher bị chặn. Ảnh tại `D:/KLTN/artifacts/ai-custom`.

Báo cáo backend/kiểm chứng đầy đủ: `../../the-ielts-spells-backend/docs/ai-configuration-center.md`. Focused AI tests: 35 pass. Full backend verify ngày 03/12/2026: 436 tests, 1 failure + 3 errors ở ZoomSyncIntegrationTests, 4 skipped; đây là nhóm lỗi đã tái hiện trước tác vụ này. Không ghi nhận toàn backend xanh. `pnpm typecheck`, `pnpm build` và browser QA bản hiện tại đều exit 0. Chưa thay đổi production hoặc dùng key thật trong kiểm thử. Backend đang chạy chưa restart nên V120 mới được áp dụng trong PostgreSQL kiểm thử; cần dùng phiên bản backend mới để Flyway áp dụng V120 trước khi sử dụng form tùy chỉnh. Chỉnh cấu hình qua giao diện sau đó không cần restart.
