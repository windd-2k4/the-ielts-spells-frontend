# Management Adaptive Learning: nghiệm thu hiện tại

Hiện trạng sau 4b: năm khu vực quản trị, giữ component/backend cũ qua tab và phạm vi toàn hệ thống. Chưa deploy/push; không coi ảnh QA là ảnh production. Nguồn: [báo cáo 4b](D:/KLTN/artifacts/phase4b/review.md), [ảnh desktop/mobile](D:/KLTN/artifacts/phase4b/screenshots.md).

## Khu vực và thao tác

| Khu vực | Route dưới /adaptive-learning | Luồng sử dụng |
|---|---|---|
| Tổng quan lớp | /overview | Chọn khóa Reading; xem học viên cần chú ý kèm lý do, lỗi phổ biến, tỷ lệ bỏ trống; mở hồ sơ |
| Học viên | /learners | Lọc khóa/lớp/tìm học viên; Năng lực, Bằng chứng, Lịch sử quyết định, Ghi đè là tab con |
| Mô hình kiến thức | /model | Kiến thức/bản đồ/inspector, Ánh xạ câu hỏi, Hoạt động; quan hệ chỉ metadata |
| Đề xuất & bằng chứng | /decisions | Đề xuất và Bằng chứng theo học viên; Nhật ký hệ thống là tab admin |
| Nâng cao | /advanced | Quy tắc/policy và Mô phỏng; so sánh v1/v2 bằng kernel thật |

Một khóa học chính là một lớp. Tổng quan dùng Reading toàn hồ sơ của học viên đang học trong khóa, gồm placement/tự luyện, không khẳng định mọi câu được giao trong lớp này. Giới hạn tổng quan/danh sách theo [báo cáo 4b](D:/KLTN/artifacts/phase4b/review.md); danh sách học viên tìm kiếm/phân trang. Tỷ lệ bỏ trống là chỉ số riêng, không vào mastery.

Admin quản trị mô hình/ánh xạ/hoạt động/mô phỏng/audit. Admissions đọc theo quyền hồ sơ có sẵn. Teacher chỉ có Tổng quan lớp, Học viên, Đề xuất & bằng chứng của khóa được cấp quyền; không được cấp đọc mọi học viên hoặc quản trị mô hình. UI dùng role hợp đồng hiện có, không thêm role toàn cục. Backend kiểm tra quyền khóa và enrollment, ngoài phạm vi bị từ chối.

Ở Học viên, chọn Ghi đè → chọn học liệu → nhập lý do và hạn tương lai trong giới hạn server → lưu. Hủy sớm cần lý do và xác nhận; lịch sử hiển thị người tạo/hủy, thời điểm/lý do. Mặc định khóa tối đa 30 ngày theo [báo cáo 4a](D:/KLTN/artifacts/phase3/phase3-4a-review.md); form đọc giới hạn từ context backend, không coi 30 là giá trị client tự quyết. Phạm vi Toàn hệ thống giữ ma trận/hồ sơ/tính lại/can thiệp cũ cho người có quyền.

## Route cũ

Các chuyển hướng giữ query có sẵn và đặt tab tương ứng:

| Route cũ | Route hiện tại |
|---|---|
| /adaptive-learning hoặc section không hợp lệ | /adaptive-learning/overview |
| /knowledge | /model?tab=knowledge |
| /components | /model?tab=components |
| /questions | /model?tab=questions |
| /activities | /model?tab=activities |
| /evidence | /decisions?tab=evidence |
| /recommendations | /decisions?tab=decisions |
| /audit | /decisions?tab=audit |
| /policy | /advanced?tab=policy |
| /validation | /advanced?tab=simulation |

Các path rút gọn trong bảng cùng prefix /adaptive-learning; overview/learners giữ tên. Quyền hiện tại vẫn áp dụng sau redirect. Teacher truy cập khu vực quản trị ngoài quyền quay về Tổng quan, không có quyền chỉ vì biết route. Nguồn: [báo cáo 4b](D:/KLTN/artifacts/phase4b/review.md), đối chiếu AdaptiveStudioPage.tsx.

## Kiểm chứng

[Báo cáo 4b](D:/KLTN/artifacts/phase4b/review.md): E2E admin/teacher 2/2, năm khu vực admin và ba khu vực teacher ở 1366×768, 390×844; không tràn ngang trang; route legacy, mô phỏng, ghi đè/hủy và 403 ngoài phạm vi. Management unit 22/22; typecheck/build workspace đạt. [JUnit riêng](D:/KLTN/artifacts/phase4b/management-final2/junit.xml). Không gộp lỗi Main cũ hoặc lượt E2E chưa đạt.

Kiểm tra contrast token trong [báo cáo 4b](D:/KLTN/artifacts/phase4b/token-contrast.json) không phải audit WCAG đầy đủ. Chưa kiểm tra tay mọi CRUD/tổ hợp lọc, trình duyệt/thiết bị vật lý hoặc Auth/RLS thật.

[Backend/API](../../the-ielts-spells-backend/docs/adaptive-learning.md), [vận hành và checklist chưa thực hiện](../../the-ielts-spells-backend/docs/adaptive-release-checklist.md), [thứ tự migration đề xuất](../../the-ielts-spells-backend/docs/migration-release-proposal.md). Hướng dẫn Word hiện tại ở [Huong_dan_Adaptive_Learning](D:/KLTN/outputs/adaptive-learning-guide-20261216/Huong_dan_Adaptive_Learning.docx).

## Giới hạn

- Chỉ Reading; Writing, Listening, Speaking chưa tích hợp vào pipeline adaptive.
- Mastery là ước lượng kiến thức, không phải band IELTS. Band chỉ lấy từ placement đã xác minh ở backend; chưa xác minh thì không gán số.
- Hệ số học, guess rate, trọng số tần suất, ngưỡng sơ bộ và điểm ôn là giá trị khởi đầu, chưa hiệu chuẩn bằng dữ liệu học viên thật. Không có độ khó từng câu đã hiệu chỉnh.
- Kết quả mô phỏng chỉ đo mức tuân thủ chính sách trên dữ liệu giả lập, không chứng minh hiệu quả học hay tăng band.
- Chưa kiểm chứng trên staging/production, Supabase Auth/RLS thật, tải lớn hoặc audit WCAG toàn bộ. E2E dùng backend/PostgreSQL thật cục bộ nhưng session/JWT QA và dữ liệu giả lập.
