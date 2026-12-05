# Gói học tập và yêu cầu nâng cấp Pro

## Luồng người dùng

- Main web: `/student/plans`. Bố cục hai gói, thẻ Pro màu thương hiệu, bảng so sánh, trạng thái gói và quỹ lượt lấy từ API. Trên điện thoại, thẻ Pro được ưu tiên trước.
- Lối vào: menu tài khoản → Gói học tập; Cài đặt → Khóa học & Gói học; AI Speaking Examiner trong thư viện/chọn chế độ; phần chấm AI chưa khả dụng trong kết quả Speaking và Writing.
- Chọn Examiner khi đang Cơ bản dẫn tới trang gói trước khi tạo attempt. Luyện tập thông thường giữ nguyên.
- Nút **Yêu cầu nâng cấp Pro** lưu yêu cầu thật, không cấp Pro ngay. Sau khi gửi, trạng thái **Chờ Admin** tồn tại qua tải lại trang; gửi lại hoặc gửi đồng thời không tạo yêu cầu chờ trùng.
- Admin: Chấm Writing & Speaking → Gói Cơ bản / Pro → Yêu cầu nâng cấp Pro. Mở hồ sơ bằng **Xem và cấp gói**, liên hệ học viên rồi đổi Pro bằng phần quản lý gói hiện có. Cấp Pro tự hoàn tất yêu cầu đang chờ; từ chối không thay đổi gói.
- Học viên Pro thấy hạn mức thực tế và lượt dùng chung còn lại; không có nút gửi yêu cầu nâng cấp. Hạn mức 0 được hiển thị đúng.
- Giá hiển thị theo yêu cầu: Cơ bản 0đ; Pro 19.000đ gạch ngang và 0đ trong giai đoạn phát triển, liên hệ để được cấp. Đây là nội dung trình bày; không tạo đơn hàng, không thu tiền và không liên kết kích hoạt gói với thanh toán. Không gửi email tự động.

## Hợp đồng API mới

| Phương thức và đường dẫn `/api/v1` | Vai trò | Kết quả |
|---|---|---|
| GET `/student/access-plan/upgrade-request` | Student | `{request: Request hoặc null}` gần nhất của chính JWT subject |
| POST `/student/access-plan/upgrade-request` | Student | Request đang chờ; idempotent khi đã có PENDING; 422 nếu đã Pro |
| GET `/admin/student-plan-upgrade-requests?page=0&size=10` | Admin | PageResponse các yêu cầu PENDING, cũ nhất trước, size tối đa 50 |
| POST `/admin/student-plan-upgrade-requests/{id}/reject` | Admin | Request REJECTED; 404 khi không tồn tại, 409 nếu đã xử lý |

Request: `id`, `studentId`, `fullName`, `studentCode`, `email`, `status`, `requestedAt`, `resolvedAt`. Trạng thái đóng: `PENDING`, `APPROVED`, `REJECTED`. API không nhận studentId/actorId từ client cho thao tác của học viên; không cho học viên đọc hàng chờ hoặc tự duyệt.

PUT `/admin/students/{id}/access-plan` khi cấp Pro tiếp tục dùng revision hiện có và đánh dấu các yêu cầu PENDING của học viên là APPROVED trong cùng transaction. Giữ nguyên quỹ 7 lượt/tuần dùng chung và logic chống trừ thêm khi thử lại.

## Dữ liệu và triển khai

- Backend migration **V123__student_plan_upgrade_requests.sql**, tiếp theo V122 hiện có. Thêm một bảng thuộc identity, FK học viên, trạng thái/metadata xử lý, unique partial index cho một yêu cầu chờ/học viên, các index đọc trạng thái và hàng chờ, RLS và revoke quyền truy cập trực tiếp.
- Khóa dòng học viên khi gửi/xử lý; cấp gói và xử lý yêu cầu cùng thứ tự khóa để tránh trùng/race. Lưu actor và thời điểm xử lý.
- Không biến môi trường mới. Không sửa migration cũ, cấu hình hoặc mã tài chính/hóa đơn.
- Chỉ khởi động phiên bản backend mới sau khi kiểm tra migration theo quy trình triển khai. Trong lượt này không khởi động lại backend đang chạy và không áp dụng migration vào dữ liệu thật.
- Nếu cần rollback ứng dụng, giữ nguyên bảng/yêu cầu và quay về bản ứng dụng cũ; không xóa dữ liệu hoặc sửa checksum migration.

## Quy tắc bảo vệ tài chính

Yêu cầu của chủ hệ thống đã được ghi tại `D:/KLTN/AGENTS.md` và AGENTS.md của cả frontend/backend: không thay đổi luồng kinh doanh tài chính, hóa đơn, thanh toán, SePay, e-invoice hoặc tác động gián tiếp của mã dùng chung nếu chưa có yêu cầu rõ ràng cho thay đổi tài chính đó. Yêu cầu về khóa học/gói AI không tự cấp quyền sửa tài chính.

## Kiểm tra

- `StudentAccessIntegrationTests`: mặc định Basic, quyền Admin, quỹ tuần dùng chung; bổ sung gửi/lấy yêu cầu theo JWT, chống trùng đồng thời, từ chối không đổi gói, cấp Pro hoàn tất yêu cầu, nhật ký người xử lý và chặn vai trò khác.
- `ModularityTests`: kiểm tra ranh giới module.
- `pnpm typecheck`, `pnpm build`, `pnpm --filter @ielts/main-web test`.
- `scripts/qa-student-plan-upgrade.mjs`: API fixtures cô lập, không gửi thay đổi vào tài khoản/dữ liệu thật; kiểm tra desktop/tablet/mobile, Basic/Pro, hạn mức 0, trạng thái tải/lỗi/thử lại, yêu cầu qua reload, menu tài khoản, quản trị cấp gói, lối vào AI, giao diện tối và không có request tài chính. Ảnh ở `D:/KLTN/artifacts/student-plan-upgrade/`.

## Kết quả kiểm tra 04/12/2026

- Backend nhóm gói + Adaptive Learning + ranh giới module: **14 test qua**, không failure/error. Log: `D:/KLTN/artifacts/upgrade-plans-isolated-recheck.log`.
- Frontend workspace typecheck/build qua; lượt main-web cuối sau điều chỉnh cũng qua. **15 test frontend qua**. Log tương ứng: `upgrade-plans-typecheck-final.log`, `upgrade-plans-build-final.log`, `upgrade-plans-delivery-typecheck.log`, `upgrade-plans-delivery-build-final.log`, `upgrade-plans-frontend-tests.log` trong artifacts.
- Playwright hoàn tất: `upgrade-plans-qa-delivery.log`, gồm cả Writing/Speaking dẫn tới gói và Examiner Cơ bản chuyển hướng trước khi tạo attempt; tham số feature lạ không làm lỗi trang.
- `git diff --check` qua; không có thay đổi mã billing/tài chính/hóa đơn. V123 không trùng phiên bản Flyway.
- Chưa có một lượt kiểm tra toàn backend hoàn toàn xanh trên snapshot cuối: các lượt đầu gặp thay đổi mã/build đồng thời; lượt output riêng ghi 451 test (445 qua, 2 lỗi, 4 sandbox bỏ qua). Hai nhóm lỗi là Adaptive Learning và bộ quét module vô tình quét cả test do đường dẫn output tùy chỉnh. Sau khi workspace được đồng bộ và chỉnh **chỉ đường dẫn build tạm** về cấu trúc `target/test-classes`, cả hai nhóm cùng test gói đã chạy lại **14/14 qua**. Không sửa/giảm kiểm thử hoặc mã tài chính để đạt kết quả này. File POM tạm đã được xóa; pom.xml chính giữ nguyên.


## Điều chỉnh bố cục và giá hiển thị

Trang dùng header một hàng, hai thẻ gọn khoảng 450px ở desktop, CTA trước giá và quyền lợi. Hai thẻ có gradient; icon dùng bộ Phosphor hiện có. Pro được ưu tiên trước trên điện thoại. Giá không gắn kỳ thanh toán vì chưa có yêu cầu quy định chu kỳ.

Kiểm tra Playwright bổ sung xác nhận header dưới 110px, CTA trong màn hình đầu desktop/điện thoại, thẻ Pro dưới 600px chiều cao ở desktop, gradient tồn tại và giá gốc nằm trong thẻ del. Giá chỉ hiển thị, POST yêu cầu nâng cấp và toàn bộ API/quyền/gói/tài chính giữ nguyên. Ảnh mới: `D:/KLTN/artifacts/student-plan-compact/`.
