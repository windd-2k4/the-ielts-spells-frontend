# Ảnh bìa trong lịch sử làm bài

`/student/history` hiển thị thumbnail 64×48 bên trái tên đề. Ảnh lấy từ `coverImage.fileUrl` của phiên bản đề đã làm, dùng cùng resolver với thư viện luyện đề; Writing ưu tiên hình Task 1 như catalog. Không ghép ảnh theo tên đề hoặc theo bản nháp hiện tại.

GET `/api/v1/student/portal/attempts` bổ sung `coverImage` (`fileUrl`, `altText` nếu có). Frontend giữ trường optional để tương thích backend cũ. Ảnh nội bộ đi qua `ApiMediaImage` với cơ chế tải tài nguyên có xác thực hiện có. Khi thiếu ảnh hoặc tải lỗi, dùng hình thay thế theo kỹ năng. Thumbnail cố định kích thước, tải lazy, không lặp lại tên đề cho trình đọc màn hình.

Backend chỉ mở rộng projection đọc và DTO; không có migration hoặc thay đổi quyền, điểm số, tài chính/hóa đơn. Cần chạy backend mới để nhận trường ảnh bìa.

Xác minh: 17 test backend liên quan qua, gồm truy vấn PostgreSQL thật, điểm/câu trả lời không đổi, chỉ lấy lịch sử của đúng học viên, cover Reading/Writing và ranh giới module. Main-web typecheck/build qua. `scripts/qa-history-illustrations.mjs` kiểm tra ảnh riêng cho hai đề cùng kỹ năng, fallback, thumbnail nằm trái tên, tìm kiếm, tiếp tục bài, sáng/tối và điện thoại. Ảnh QA dùng dữ liệu cô lập tại `D:/KLTN/artifacts/history-illustrations/`.
