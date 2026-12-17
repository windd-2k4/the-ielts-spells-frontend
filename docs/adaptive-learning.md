# Adaptive Learning: tài liệu hiện tại

Tài liệu mô tả source hiện tại; chưa deploy/push. Main Web có Hôm nay, Luyện tập, Tiến bộ; Management có Tổng quan lớp, Học viên, Mô hình kiến thức, Đề xuất & bằng chứng, Nâng cao. Sổ lỗi sai/lịch sử và công cụ quản trị cũ là tab con, không phải danh sách màn độc lập như bản trước.

- [Main Web và chuyển hướng route cũ](spellie-learning-journey.md).
- [Management Web, quyền và nghiệm thu](adaptive-studio-acceptance.md).
- [Backend: placement → source evidence → mastery v2 → đề xuất → micro → khóa giáo viên](../../the-ielts-spells-backend/docs/adaptive-learning.md).
- [Checklist chưa thực hiện và rollback](../../the-ielts-spells-backend/docs/adaptive-release-checklist.md); [thứ tự migration đề xuất](../../the-ielts-spells-backend/docs/migration-release-proposal.md).
- [Hướng dẫn Word hiện tại](D:/KLTN/outputs/adaptive-learning-guide-20261216/Huong_dan_Adaptive_Learning.docx), ảnh lấy từ [4a](D:/KLTN/artifacts/phase3/screenshots-4a/index.md) và [4b](D:/KLTN/artifacts/phase4b/screenshots.md), không phải ảnh production.
- [Báo cáo kiểm thử gần nhất 4b](D:/KLTN/artifacts/phase4b/review.md); [audit thiết kế cũ](adaptive-studio-audit.md) chỉ để tra lịch sử.

## Giới hạn

- Chỉ Reading; Writing, Listening, Speaking chưa tích hợp vào pipeline adaptive.
- Mastery là ước lượng kiến thức, không phải band IELTS. Band chỉ lấy từ placement đã xác minh ở backend; chưa xác minh thì không gán số.
- Hệ số học, guess rate, trọng số tần suất, ngưỡng sơ bộ và điểm ôn là giá trị khởi đầu, chưa hiệu chuẩn bằng dữ liệu học viên thật. Không có độ khó từng câu đã hiệu chỉnh.
- Kết quả mô phỏng chỉ đo mức tuân thủ chính sách trên dữ liệu giả lập, không chứng minh hiệu quả học hay tăng band.
- Chưa kiểm chứng trên staging/production, Supabase Auth/RLS thật, tải lớn hoặc audit WCAG toàn bộ. E2E dùng backend/PostgreSQL thật cục bộ nhưng session/JWT QA và dữ liệu giả lập.
