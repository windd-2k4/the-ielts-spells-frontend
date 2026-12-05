# Phase B — Spellie Learning Journey

## B0. Khảo sát và quyết định

Student Portal dùng Next App Router, Supabase cho phiên đăng nhập, API Spring cho nghiệp vụ. Bài tập hiện hữu có nhóm lọc Tất cả / Cần làm / Đã xong và điểm vào thích ứng. Tiến độ trỏ tới lịch sử bài làm. Theo phản hồi của người dùng, giữ nguyên menu Tiến độ desktop/mobile và `/student/progress` mở lịch sử tại `/student/history`. Hành trình học tập riêng ở `/student/journey`, mở từ Bài tập; không thay thế lịch sử. Nhóm lọc trong Bài tập giữ nguyên vị trí, đổi tên thành “Spellie & Lỗi sai” để không gán nhãn AI cho thuật toán theo quy tắc.

Tham chiếu ảnh: dùng hierarchy Spellie → nhiệm vụ chính → năng lực và lối ôn tập; sổ tay hiển thị nhóm có thể mở rộng; bản đồ dùng nhãn và thanh mastery ngắn gọn. Không sao chép các tỷ lệ hoặc quan hệ trên ảnh. Mỗi đường nối phải xuất phát từ mô hình thật; không thêm chuỗi cấp độ hoặc khóa bài giả.

Backend thực tế là `weighted-average-v1`, giữ 80% trạng thái cũ, thêm 20% kết quả câu trả lời, ngưỡng 75%. Confidence theo số bằng chứng đã có, không phải xác suất hiệu chuẩn. Chỉ Reading có pipeline hiện tại. Sự kiện lưu câu đúng/sai, dạng câu, thời điểm và bài gốc; không lưu snapshot mastery sau từng câu. Có snapshot lúc ra quyết định và trước/sau bài luyện được liên kết. Question Review hiện hữu kiểm tra chủ sở hữu, enrollment và quyền công bố kết quả/lời giải.

## Asset Spellie

Tái sử dụng các raster 2D ở `apps/main-web/public/images/spellie-v2/`; không tạo linh vật mới.

| Ngữ cảnh | Asset hiện có |
|---|---|
| Chào hỏi, chưa có bằng chứng | `spellie_owl_greeting.webp` |
| Hướng dẫn bài tiếp theo | `spellie_owl_teacher.webp` |
| Suy nghĩ, phân tích | `spellie_owl_thinking.webp` |
| Động viên khi kết quả giảm hoặc còn cần củng cố | `spellie_owl_encouraging.webp` |
| Xem lại lỗi sai | `spellie_owl_reading.webp` |
| Cải thiện hoặc vượt ngưỡng sau bài luyện | `spellie_owl_celebration.webp` |
| Tính năng tạm tắt / chờ | `spellie_owl_idle.webp` |

Bộ v2 còn có writing, listening và các biến thể encouraging v2/v3; bộ `images/spellie/` có brand, welcome, teacher, examiner, feedback, celebration và avatar. Speaking có pack pose riêng trong examiner hiện hữu; Phase B không thay đổi các pack này. `SpellieCompanion` chọn ảnh theo mood, hỗ trợ lời thoại, action, thu gọn và reduced motion. Không có TTS hay LLM mới.

## B1–B4. Các màn và dữ liệu

- **Hôm nay:** Spellie theo ngữ cảnh, bài ưu tiên nổi bật, mastery/evidence/thời lượng/độ khó khi có, lý do đề xuất mở rộng; tối đa 6 kiến thức có bằng chứng; lối vào sổ tay/tiến bộ. Streak lấy từ Portal, ghi rõ đây là chuỗi hoạt động.
- **Bản đồ kỹ năng:** dùng mô hình Reading thật; bộ lọc đã/chưa đánh giá, tìm kiếm, map/list, pan/zoom/fullscreen. Mobile mặc định list. Chưa đánh giá là “—”; chỉ có ngưỡng 75% thật, không tự thêm các dải phân loại. Chi tiết dùng dialog có focus trap/Escape; mobile thành bottom sheet.
- **Bài luyện đề xuất:** bắt đầu/tiếp tục qua endpoint start hiện hữu. Không thêm Practice Engine. Quy tắc chọn và nguồn đề xuất thủ công/tự động được giải thích bằng nội dung dễ hiểu.
- **Sổ tay lỗi sai:** nhóm theo kiến thức, dạng câu, bài, ngày hoặc kỹ năng; count lấy toàn bộ bằng chứng thuộc học viên, phân trang server. Chỉ mở câu cụ thể mới lấy prompt, đáp án đã nộp và lời giải. Quyền công bố được kiểm tra lại khi xem, kể cả khi bằng chứng cũ đã được lưu.
- **Tiến bộ:** mastery distribution hiện tại và timeline quyết định, kết quả bài luyện có snapshot trước/sau. Lọc theo kiến thức trên trang lịch sử đang xem; không nội suy thành lịch sử sau từng câu. Mốc vượt ngưỡng chỉ xuất hiện nếu snapshot thực chứng minh.
- **Sau luyện:** trang kết quả Reading có lối xem cập nhật của bài luyện liên kết. Hành trình theo attempt hiển thị lời phản hồi Spellie dựa trên snapshot thực, kể cả khi mastery giảm. Xem đáp án không tăng mastery.

Contextual guidance là hàm template thuần, dựa trên profile, đề xuất và snapshot có thật. Không suy đoán nguyên nhân nhận thức của lỗi sai, không quy mastery thành IELTS Band. Lỗi API, không có nội dung luyện, chưa có dữ liệu và feature tạm tắt là các trạng thái riêng.

## API mới và quyền

Không migration, không môi trường production mới. Không sửa thuật toán, phân quyền quản trị hay quy trình tài chính.

| API dưới `/api/v1/student/adaptive-learning` | Nguồn và quyền |
|---|---|
| POST `/journey/refresh` | Đồng bộ như refresh hiện hữu; trả profile, đề xuất hiện tại, metadata kiến thức/quan hệ; `identity.profile.self.update` |
| GET `/mistakes?groupBy=&page=&size=` | Count nhóm từ bằng chứng của subject JWT; `identity.profile.self.read` |
| GET `/mistakes/items?groupBy=&key=&page=&size=` | Các câu trong nhóm của chính học viên |
| GET `/mistakes/review?attemptId=&questionKey=` | Bằng chứng phải thuộc học viên, rồi Testing kiểm tra lại quyền xem; không trả prompt/answer/correctAnswers/explanation khi kết quả bị ẩn |
| GET `/decisions?page=&size=` | Lịch sử quyết định theo subject JWT; không nhận learner ID từ client |

`groupBy` chỉ chấp nhận COMPONENT / QUESTION_TYPE / ATTEMPT / RECENT / SKILL. Ngày nhóm theo Asia/Ho_Chi_Minh. Bằng chứng dùng mapping hiện tại; thay đổi mapping không được giả làm snapshot lịch sử. Đọc review không gọi cập nhật năng lực. Không truy cập repository/DTO nội bộ Testing từ module adaptive; facade `AdaptiveReadingPractice` chuyển DTO tại biên module.

## Kiểm chứng

File chính: `LearningJourney.tsx`, `SpellieCompanion.tsx`, `journeyGuidance.ts`, `SkillExplorer.tsx`, `MistakeNotebook.tsx`, `JourneyProgress.tsx`, `AdaptivePracticeOutcome.tsx` trong feature `adaptive-learning`; contract đồng bộ ở `packages/contracts/src/adaptive-learning.ts`. Backend có `AdaptiveJourneyService`, `AdaptiveJourneyDtos`, các endpoint trong `StudentAdaptiveLearningController`, và facade review thuộc `testing/AdaptiveReadingPractice`.

Các lệnh: `pnpm typecheck`, `pnpm build`, `pnpm --filter @ielts/main-web test`, backend `mvn verify -q`.

- Test template kiểm tra chưa có bằng chứng, tạm tắt, ít bằng chứng, có đề xuất, không có bài phù hợp, cải thiện, giảm và vượt ngưỡng; snapshot thiếu không được tính chênh lệch.
- Test tích hợp kiểm tra ownership, chống giả learnerId, count nhóm, validation 400, quyền xem đáp án hiện tại và trường hợp bị thu hồi; mastery không đổi khi mở review.
- `scripts/qa-spellie-journey.mjs`: mặc định dùng fixture ghi rõ nguồn cho loading/error/empty/disabled/review bị ẩn và visual QA. `JOURNEY_QA_REAL=true` forward tất cả API tới Spring/PostgreSQL biệt lập, không trả fixture nghiệp vụ.
- `scripts/qa-adaptive-main-real.mjs`: kiểm tra từ nút bài tập, bắt đầu Reading thật, lưu/nộp qua HTTP, hoàn thành recommendation và xem cập nhật trên Hành trình.

Artifact ở `D:/KLTN/artifacts/spellie-journey/fixtures/` và `real/`. Không dùng dữ liệu học viên thật để tạo bài làm thử. Baseline trước Phase B nằm ở artifact Adaptive Learning/Studio của lượt nghiệm thu trước; có ghi rõ đó là ảnh phiên bản cũ.

Kết quả đã chạy:

- Typecheck toàn workspace và build cả hai app: đạt. Build Main được chạy lại sau các sửa thị giác cuối.
- Frontend: 16 test đạt, gồm template chưa có dữ liệu, ít bằng chứng, giảm/cải thiện/vượt ngưỡng và không làm tròn 74,99% thành trạng thái 75%.
- Backend: 468 test, 0 failure/error, 16 skipped (có lớp browser QA opt-in). Lượt `mvn verify -q` hoàn thành test nhưng bị Windows khóa file JAR của server local ở bước repackage; đã giải phóng file và chạy `mvn -DskipTests verify -q` thành công. Server local chạy bản sao JAR riêng để không khóa artifact build về sau.
- API mới: 11 test tích hợp Adaptive Learning đều đạt; xác nhận trả 400 cho bộ lọc sai, chặn xem chéo học viên, kết quả bị ẩn/thu hồi và enrollment không còn quyền. Mở review không làm tăng mastery.
- Browser với Spring/PostgreSQL biệt lập: 52 screenshot, không lỗi JavaScript/HTTP 500/tràn ngang toàn trang. Viewport 1920×1080, 1366×768, 768×1024, 390×844, light/dark; kiểm tra cả điểm vào Bài tập.
- Vòng luyện thật: bắt đầu từ UI, lưu/nộp bằng HTTP thật, recommendation COMPLETED, snapshot 60% → 68% hiển thị trên Hành trình. Kiểm tra riêng trang kết quả Reading và CTA đến đúng outcome đã đạt.
- Lượt fixture trước có 56 screenshot cho lỗi/empty/disabled/nội dung chưa khả dụng/review bị ẩn; bộ fixture được chạy lại sau bản sửa cuối.

Đối chiếu ảnh và sửa: giảm thanh công cụ graph thành một hàng ở desktop; mobile mặc định list và chi tiết bottom sheet; khôi phục menu Tiến độ desktop/mobile về lịch sử theo phản hồi người dùng; đưa kiến thức được đề xuất và có bằng chứng lên trước kiến thức chưa đánh giá; thay nhãn số thứ tự mục ôn để không nhầm với số câu thật; giữ độ chính xác hiển thị quanh ngưỡng; dùng cùng ThemeContext của Main web. Không sao chép số liệu hay tạo quan hệ tiên quyết từ ảnh tham chiếu.

Ảnh thật: [Hôm nay](D:/KLTN/artifacts/spellie-journey/real/today-1366-light.png), [bản đồ](D:/KLTN/artifacts/spellie-journey/real/skills-1366-light.png), [sổ tay dark](D:/KLTN/artifacts/spellie-journey/real/mistakes-1366-dark.png), [review](D:/KLTN/artifacts/spellie-journey/real/mistake-review-desktop.png), [mobile](D:/KLTN/artifacts/spellie-journey/real/today-390-dark.png), [kết quả bài luyện](D:/KLTN/artifacts/spellie-journey/real/result-adaptive-outcome.png). [Kết quả visual QA](D:/KLTN/artifacts/spellie-journey/real/results.json), [vòng luyện](D:/KLTN/artifacts/spellie-journey/real/main-results.json), [cầu nối kết quả](D:/KLTN/artifacts/spellie-journey/real/result-page-results.json).

Backend local đã cập nhật ở 8081, health UP; không có migration mới cần áp dụng. Chạy QA real bằng harness opt-in `AdaptiveStudioBrowserQaTests#serveBrowserWorkspace` với `ADAPTIVE_STUDIO_UI_QA=true`; harness ghi `ready.json` tại artifact Adaptive Studio. Script dùng `PLAYWRIGHT_MODULE` trỏ tới Playwright đã cài. Đặt `JOURNEY_QA_REAL=true` cho bộ visual; `JOURNEY_QA_RESULT_ONLY=true` cho kiểm tra lại cầu nối kết quả mà không tạo thêm bài luyện. Sau cùng tạo file `done` cạnh `ready.json` để đóng server/container QA; harness có timeout 20 phút.

## Giới hạn được thể hiện trên giao diện

- Chỉ Reading; không tạo nút Listening/Writing/Speaking khi mô hình không có dữ liệu.
- Chưa có lịch sử sau từng câu, dự báo hay achievement mới; không tạo biểu đồ hoặc huy hiệu giả.
- Quan hệ hiện là metadata, chưa chi phối chọn bài hoặc khóa nội dung.
- Chưa có nghiệp vụ đánh dấu lỗi đã ôn/lưu lỗi; không thêm toggle giả.
- Sổ tay chỉ bao gồm bằng chứng được mô hình theo dõi. Quyền xem hiện tại luôn quyết định khả năng mở đáp án; count lỗi cũ không đồng nghĩa với được phép đọc lời giải.

## Điều chỉnh giao diện theo phản hồi ngày 04/12/2026

- Bài tập → Spellie & Lỗi sai và tab Bài luyện đề xuất dùng hàng bài luyện gọn: nhãn Reading, tên bài, thời lượng/độ khó khi có, nút bắt đầu/tiếp tục. Lý do đề xuất thu gọn bằng details. Không hiển thị trang tổng quan năng lực lớn trong danh sách Bài tập.
- Sổ tay chia nhóm thành các trang ghi chú, minh họa riêng cho chọn đáp án, đúng/sai, sơ đồ, tìm thông tin và đọc hiểu. Minh họa là SVG/icon và CSS, không tạo nội dung hay chẩn đoán lỗi giả. Khi mở câu hỏi, trang ghi chú tách câu hỏi, câu trả lời, đáp án đúng và lời giải đã công bố.
- Tiến bộ là đường hành trình qua bài luyện thật: chặng hoàn thành, chặng hiện tại, kết quả trước/sau. Ngôi sao chỉ xuất hiện khi snapshot thật vượt ngưỡng; không thêm XP, cấp độ, khóa bài hoặc phần thưởng giả. Các gợi ý trước vẫn đọc được trong mục thu gọn, giữ phân trang/bộ lọc hiện có.
- Không đổi API, quyền, backend hoặc dữ liệu; menu Tiến độ tiếp tục mở lịch sử làm bài như cũ.
- Kiểm tra trình duyệt bằng `scripts/qa-spellie-journey.mjs`: fixtures chỉ trong QA; ảnh tại `D:/KLTN/artifacts/spellie-journey/redesign`. Đối chiếu desktop/mobile, sáng/tối, mở trang ghi chú, Escape, kết quả bị ẩn và lỗi mở bài.
- Kết quả lượt redesign: 34 test frontend đạt; Main typecheck/build đạt; 56 ảnh QA đạt, không tràn ngang/lỗi runtime/HTTP 500. Đã kiểm tra chặng hoàn thành đứng trước chặng hiện tại, bài luyện nằm trong viewport đầu, mở đáp án được phép và chặn nội dung bị ẩn. Frontend đã khởi động lại sau build.
