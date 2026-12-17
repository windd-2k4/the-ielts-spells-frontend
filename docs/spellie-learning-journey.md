# Hành trình adaptive trên Main Web

Hiện có ba view Hôm nay, Luyện tập, Tiến bộ; Sổ lỗi sai và Lịch sử nằm dưới Tiến bộ, không còn năm màn độc lập hoặc bản đồ quan hệ cho học viên. [Báo cáo 4a](D:/KLTN/artifacts/phase3/phase3-4a-review.md), [hồi quy 4b](D:/KLTN/artifacts/phase4b/review.md).

## View và luồng

| View | Route | Thao tác/dữ liệu |
|---|---|---|
| Hôm nay | /student/journey?view=today | Mục tiêu Reading, band placement verified và nguồn; chưa xác minh hiện Chưa xác minh; ngày thi/số ngày còn lại; một bài ưu tiên với lý do; ôn lại đến hạn, tiến độ tuần |
| Luyện tập | /student/journey?view=practice | Bài nhỏ đã đề xuất, lý do; Bắt đầu/Tiếp tục cùng attempt; nộp/chấm mới hoàn thành |
| Tiến bộ | /student/journey?view=progress | Danh sách kiến thức theo ưu tiên engine; mở chi tiết; tab Kiến thức/Sổ lỗi sai/Lịch sử |

Hôm nay gọi POST journey/refresh cả khi quay lại từ view khác để xét khóa giáo viên hết hạn. Không đổi dữ liệu thì backend gần no-op sau khi projection sẵn, không replay lại evidence. Tiến độ tuần đếm hoạt động đã ghi nhận theo Asia/Ho_Chi_Minh, không phải mức tăng mastery. Band/mục tiêu/ngày thi qua goal-gap và StudentPortalController, không tạo nguồn mục tiêu khác hoặc lấy mastery làm band.

Kiến thức dùng bốn trạng thái Đạt ngưỡng / Cần luyện / Sơ bộ / Chưa đánh giá. Dưới hai câu trả lời/chấm/ánh xạ không hiện số mặc định; ngưỡng xác nhận mặc định năm theo [báo cáo 2b](D:/KLTN/artifacts/mastery-2b/verification.md). Độ chắc chắn bằng Thấp/Vừa/Cao, là chỉ báo hỗ trợ bằng chứng chưa hiệu chuẩn. Không hiện quan hệ tiên quyết hoặc khóa bài theo graph.

Sổ lỗi sai nhóm câu theo kiến thức/dạng/bài/ngày/kỹ năng, phân trang server. Chỉ mở câu mới lấy prompt/đáp án/lời giải và kiểm tra lại quyền công bố/ownership. Lịch sử dùng snapshot quyết định và kết quả đã lưu, không dựng mastery sau từng câu hoặc lộ trình nhiều bước giả. Snapshot khác version không tạo chênh lệch giả.

Luồng luyện: mở đề xuất → POST start → lưu đáp án → nộp/chấm qua Testing → đồng bộ evidence → recommendation COMPLETED → xem tiến bộ/lịch sử. Chỉ nhóm câu đã pin được giao và chấm; micro không được dùng làm placement hoặc quy thành band. Khi thiếu nội dung/tính năng tắt/lỗi API phải hiển thị trạng thái thật, không giả thành công.

## Route cũ và điểm vào

| Điểm vào/route cũ | Đích hiện tại |
|---|---|
| /student/journey hoặc view không hợp lệ | View Hôm nay; không nhất thiết sửa URL thành view=today |
| view=skills | view=progress&tab=knowledge |
| view=mistakes | view=progress&tab=mistakes |
| view=progress&attemptId=… không có tab | Giữ attemptId, thêm tab=history |
| /student/progress | /student/journey?view=progress |
| Bài tập → Spellie & Lỗi sai | Bài đề xuất gọn và lối mở hành trình; không thay lịch sử bài thi |

tab=knowledge/mistakes/history là tab con của progress. Link Tiến độ desktop/mobile/sidebar vào view Tiến bộ; lịch sử bài làm đầy đủ vẫn có lối riêng. Nguồn: [báo cáo 4a](D:/KLTN/artifacts/phase3/phase3-4a-review.md), LearningJourney.tsx, JourneyKnowledgeProgress.tsx.

## Component và API

Tái sử dụng LearningJourney, ReadingGoalGap, JourneyKnowledgeProgress, SkillDetail, MistakeNotebook, JourneyProgress, AdaptivePracticeOutcome và contract @ielts/contracts. Spellie dùng asset/mood/template có sẵn, không đồng nghĩa thêm LLM/RAG hoặc chẩn đoán nguyên nhân sai.

API dưới /api/v1/student/adaptive-learning: POST /journey/refresh, GET /profile, POST /refresh, GET /recommendation-status, POST /recommendations/{id}/start, GET /mistakes, /mistakes/items, /mistakes/review, /decisions. Subject từ JWT; không cho client chỉ định học viên khác. Mục tiêu ở GET /student/placement-tests/goal-gap; sửa qua /student/portal/target-band và /exam-plan. [Chi tiết backend](../../the-ielts-spells-backend/docs/adaptive-learning.md).

## Nguồn kiểm chứng

[Ảnh 4a](D:/KLTN/artifacts/phase3/screenshots-4a/index.md), [báo cáo 4a](D:/KLTN/artifacts/phase3/phase3-4a-review.md). [Báo cáo 4b](D:/KLTN/artifacts/phase4b/review.md): Main unit 41/41; E2E 3/3 qua [JUnit Main](D:/KLTN/artifacts/phase4b/main-final/junit.xml); typecheck/build đạt. Có ca band bị client sửa, thiếu dữ liệu, Sơ bộ/Chưa đánh giá và vòng micro. Đây là QA backend/PostgreSQL cục bộ với JWT/session giả lập, không phải Supabase production.

[Checklist phát hành/rollback](../../the-ielts-spells-backend/docs/adaptive-release-checklist.md), [thứ tự migration đề xuất](../../the-ielts-spells-backend/docs/migration-release-proposal.md), [hướng dẫn Word](D:/KLTN/outputs/adaptive-learning-guide-20261216/Huong_dan_Adaptive_Learning.docx).

## Giới hạn

- Chỉ Reading; Writing, Listening, Speaking chưa tích hợp vào pipeline adaptive.
- Mastery là ước lượng kiến thức, không phải band IELTS. Band chỉ lấy từ placement đã xác minh ở backend; chưa xác minh thì không gán số.
- Hệ số học, guess rate, trọng số tần suất, ngưỡng sơ bộ và điểm ôn là giá trị khởi đầu, chưa hiệu chuẩn bằng dữ liệu học viên thật. Không có độ khó từng câu đã hiệu chỉnh.
- Kết quả mô phỏng chỉ đo mức tuân thủ chính sách trên dữ liệu giả lập, không chứng minh hiệu quả học hay tăng band.
- Chưa kiểm chứng trên staging/production, Supabase Auth/RLS thật, tải lớn hoặc audit WCAG toàn bộ. E2E dùng backend/PostgreSQL thật cục bộ nhưng session/JWT QA và dữ liệu giả lập.
