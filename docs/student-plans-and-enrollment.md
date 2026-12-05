# Ghi danh và gói Cơ bản / Pro

## Quy tắc đã triển khai

- Mở ghi danh trong khóa học hiển thị ngay danh sách học viên hoạt động, có tìm kiếm, phân trang, trạng thái đang tải, lỗi và thử lại. Học viên đã ghi danh được vô hiệu hóa.
- Một màn hình chọn học viên, trạng thái ban đầu và ghi chú; lưu bằng một POST. Admin có thể ghi danh ACTIVE ngay. Nhân viên có quyền ghi danh nhưng thiếu quyền quản lý trạng thái chỉ tạo PENDING.
- Tạo khóa học không yêu cầu/không gửi học phí. Chỉnh sửa khóa học giữ nguyên học phí cũ trong payload để tránh xóa dữ liệu đang được tài chính sử dụng.
- Không thay đổi luồng tài chính, hóa đơn hoặc thanh toán.
- Học viên mặc định Cơ bản. Admin cấp Pro thủ công tại hồ sơ học viên → Gói & quyền AI, hoặc Chấm Writing & Speaking → Gói Cơ bản / Pro.
- Pro bổ sung AI Speaking Examiner, AI Speaking và Writing Evaluation. Các quyền học tập khác giữ theo cơ chế hiện có.
- Mặc định **7 lượt/tuần dùng chung cả ba chức năng**, có thể điều chỉnh từ 0 đến 1000 cho từng học viên. Hạn mức không nhân ba.
- Tuần bắt đầu thứ Hai 00:00 theo `Asia/Ho_Chi_Minh`. Truy vấn chỉ tính lượt của tuần hiện tại, không cần job reset.
- Mỗi attempt/phiên tính một lượt. Thử lại/tải lại cùng attempt không trừ thêm. Phiên Examiner bao gồm chấm Speaking tự động, không thu thêm lượt cho phần chấm đó. Full Writing gồm hai task vẫn là một attempt/một lượt.
- Hạ gói hoặc đổi hạn mức giữ nguyên lịch sử và lượt đã dùng. Hạ về Cơ bản ngăn yêu cầu AI mới; không xóa kết quả cũ.

## Tích hợp

| API | Vai trò | Nội dung |
|---|---|---|
| GET `/api/v1/admin/students?active=true&q=&page=0&size=10` | Theo quyền danh sách học viên hiện có | Danh sách cho bộ chọn |
| POST `/api/v1/admin/enrollments` | Quyền enrollment.create; ACTIVE cần enrollment.status.manage | Ghi danh với `courseId`, `studentId`, `notes`, `status` |
| GET/PUT `/api/v1/admin/students/{id}/access-plan` | Admin | Đọc/cập nhật gói, hạn mức và revision |
| GET `/api/v1/student/access-plan` | Học viên | Gói và quỹ lượt của chính mình |

PUT gói gửi `{plan, weeklyLimit, revision}`. Xung đột revision trả 409 và giữ bản nhập trên giao diện; Admin tải lại để hòa giải trước khi lưu. Không đủ gói trả 403 `PRO_REQUIRED`; hết quỹ chung trả 429 `WEEKLY_AI_LIMIT`. Backend kiểm tra quyền và khóa dòng học viên để bảo vệ lượt cuối khi có yêu cầu đồng thời.

Backend dùng migration `V121__student_basic_pro_access.sql`. Không sửa migration cũ. Các bản ghi entitlement tháng cũ được giữ nguyên; ba chức năng Pro sử dụng gói và quỹ tuần mới, giao diện quản trị đã thay phần sửa quota tháng bằng cấu hình gói.

## Kiểm tra giao diện

Script `scripts/qa-student-plans-enrollment.mjs` dùng Playwright và API fixtures cô lập; không gửi thay đổi đến dữ liệu thật. Bao phủ danh sách ban đầu, phân trang, học viên trùng, lỗi/thử lại, một POST ghi danh, form tạo khóa không có học phí, đổi gói/hạn mức, xung đột, hạ gói giữ lượt và hiển thị gói ở main web trên các kích thước màn hình.

Typecheck và build cả workspace: `pnpm typecheck`, `pnpm build`. Backend có kiểm thử PostgreSQL/Testcontainers cho migration, phân quyền, quỹ dùng chung, tranh chấp lượt cuối, reset tuần và ghi danh không cần học phí.

Backend đang chạy chưa được khởi động lại; migration mới chưa được áp dụng vào cơ sở dữ liệu đang sử dụng. Thử nghiệm migration và API dùng PostgreSQL cô lập của Testcontainers.

## Kết quả xác minh ngày 04/12/2026

- Backend `mvn verify`: BUILD SUCCESS, 443 kiểm thử được phát hiện; 439 qua, 4 kiểm thử SePay e-invoice sandbox bỏ qua. Không có failure/error.
- Nhóm kiểm thử liên quan trực tiếp: 31 qua, bao gồm phân quyền, ghi danh, quỹ chung và Speaking/Writing.
- Frontend: typecheck và build cả workspace qua. Kiểm tra Playwright qua trên desktop/tablet/mobile, có ảnh tại `D:/KLTN/artifacts/student-plans-enrollment/`.
- Flyway: 121 phiên bản không trùng, migration áp dụng thành công trên PostgreSQL Testcontainers.
- Không thực hiện commit, push, deploy hoặc khởi động lại backend.
