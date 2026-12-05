# Adaptive Learning Studio — triển khai và kiểm chứng

Ngày kiểm tra: 04/12/2026. Phạm vi: Reading trên Management web và Main web.

### Cập nhật màu theo Management

Studio dùng trực tiếp bảng màu `--a-*` của khung Management, thay vì tự theo `prefers-color-scheme`. Khi hệ điều hành tối nhưng Management vẫn sáng, Studio cũng giữ bảng màu sáng đồng nhất. Thay đổi chỉ nằm trong CSS của Studio. Bộ visual regression `scripts/qa-adaptive-studio-colors.mjs` kiểm tra token nền/chữ/viền/brand, desktop và mobile với cả hai tùy chọn hệ điều hành; fixture chỉ phục vụ kiểm tra thị giác. Ảnh kiểm chứng mới nằm tại `D:/KLTN/artifacts/adaptive-studio-colors/`; ảnh dark độc lập trong lượt nghiệm thu trước là baseline cũ.

## Cách tổ chức đã thay đổi

- Management có workspace riêng tại `/adaptive-learning/overview`, nằm trong Nội dung đào tạo.
- Hồ sơ học viên chỉ giữ tóm tắt năng lực, đề xuất hiện tại và deep link `/adaptive-learning/learners?learnerId=…`.
- Main web giữ nguyên cấu trúc trang Bài tập; “AI đề xuất & Lỗi sai” nằm trong nhóm Tất cả / Cần làm / Đã xong.
- Studio có tổng quan độ phủ, graph/list kiến thức, inspector chỉnh sửa, ánh xạ câu hỏi, hoạt động, ma trận học viên, phân tích từng học viên, bằng chứng, quyết định, sandbox, quy tắc và audit.

## Đối chiếu với ảnh TO-BE

| Tham chiếu | Cách áp dụng | Giới hạn theo dữ liệu thật |
|---|---|---|
| Neo4j | Explorer, canvas, inspector; pan/zoom/fit, bố cục lưới/vòng, minimap, fullscreen, chọn nút và quan hệ | Nút Reading dạng nhãn dễ đọc; không tạo taxonomy giả. Quan hệ hiện là metadata |
| Bảng enterprise | Bảng dữ liệu và inspector song song; toolbar và header; cuộn trong bảng; chỉnh sửa ngay panel | Không đưa ID/URL lên hàng dữ liệu chính |
| Learning analytics | Ma trận số có legend và thanh năng lực từng kiến thức | Không dự báo, không cộng mastery thành band, không dựng “AI insight” thiếu căn cứ |
| Knowledge matrix | Hàng kiến thức, cột học viên, ưu tiên hàng có bằng chứng; ô thiếu dữ liệu là “—” | Phạm vi là học viên trên trang danh sách hiện tại, không giả làm thống kê toàn lớp |
| Activity log | Danh sách thay đổi, inspector trước/sau, thời điểm, actor trong thông tin kỹ thuật | Bắt đầu ghi từ V125, không dựng lại lịch sử cũ |
| Learning paths | Lựa chọn đối tượng đồng bộ và quyết định có trạng thái, lý do, kết quả bài luyện | Hệ thống có đề xuất ưu tiên; chưa có lộ trình dài hạn đa bước |
| Simulator | Rail điều khiển, biểu đồ trace, bảng bước và điều khiển tiến/lùi | Kịch bản được ghi rõ là giả định; tính bằng kernel thật, không ghi năng lực học viên |

Những điểm được sửa sau lượt screenshot đầu: kích thước chữ nút graph trên laptop; focus tránh đẩy nút ra ngoài khung; giữ inspector sau lưu; nền dark mode đồng bộ; checkbox; mobile mặc định dùng bảng; ưu tiên hàng ma trận có bằng chứng.

## Kiểm tra useAuth

- Một AuthProvider ở root bao RouterProvider; App không tạo provider thứ hai.
- Context và hook nằm trong module ổn định `auth/sessionContext.ts`; module provider chỉ export component, barrel cũ vẫn tương thích.
- Đã kiểm tra hot update provider, hot update barrel và reload qua trình duyệt. Không xuất hiện lỗi `useAuth must be used inside AuthProvider` hay lỗi render React.
- Quyền không thay đổi: Admin quản trị; Admissions xem dữ liệu học viên; Teacher/Student không được cấp quyền quản trị toàn hệ thống.

## Kiểm tra vòng học tập thật

1. Đồng bộ bài Reading đã chấm, chỉ khi kết quả được phép công bố và học viên có quyền với bài đó.
2. Câu đã trả lời có ánh xạ cập nhật từng bước theo `weighted-average-v1`: 80% trạng thái cũ + 20% kết quả mới.
3. Đề xuất dựa trên mastery thấp nhất dưới 75%, mapping đang bật; priority phân xử trường hợp bằng nhau.
4. Bắt đầu từ Main web tạo hoặc tiếp tục bài luyện thật, ràng buộc recommendation với attempt.
5. Lưu đáp án, nộp, chấm và đồng bộ kết quả đánh dấu đề xuất COMPLETED; lưu mastery trước/sau và tạo đề xuất tiếp nếu đủ điều kiện.
6. Lặp sự kiện hoặc đồng bộ không nhân đôi bằng chứng. Tính lại giữ lịch sử; can thiệp có actor và lý do.

Test HTTP chuẩn trong `AdaptiveLearningIntegrationTests` xác nhận 40% → 52% sau bài luyện, kiểm tra sở hữu bài, phân quyền, công bố kết quả, thiếu nội dung và idempotency. Bộ Studio bổ sung kiểm tra vòng lặp quan hệ, tự liên kết, trùng quan hệ, audit, ánh xạ cụ thể/mặc định, ma trận, phân trang bằng chứng và sandbox không ghi dữ liệu.

Lượt Main web qua trình duyệt đã bắt đầu từ UI, lưu/nộp bằng HTTP thật và quay lại UI xem lịch sử. Kết quả QA biệt lập: COMPLETED, mastery 60% → 68%. Đây là hai kịch bản khác nhau, không phải dữ liệu tài khoản đang sử dụng.

## Backend và contract

Các file chính để review: frontend `apps/management-web/src/features/adaptive-studio/` (route, graph, mapping, phân tích, sandbox và CSS), `components/student/StudentAdaptiveLearning.tsx` (tóm tắt); backend `adaptivelearning/application/AdaptiveStudioService.java`, `presentation/admin/AdaptiveStudioController.java`, `application/dto/AdaptiveStudioDtos.java` và facade `testing/AdaptiveReadingPractice.java`. Kiểm thử nằm trong `AdaptiveLearningIntegrationTests`, harness opt-in `AdaptiveStudioBrowserQaTests` và các script QA nêu bên dưới.

Migration mới: `V125__adaptive_studio_model_audit.sql`, thêm bảng audit, không sửa/xóa dữ liệu cũ. Không thay đổi công thức, ngưỡng hay quy trình tài chính.

Prefix API mới: `/api/v1/admin/adaptive-learning/studio`.

| API | Hành vi | Quyền |
|---|---|---|
| GET `/policy` | Công thức và quy tắc thật, chỉ đọc | `student.profile.read` |
| POST `/components`, PUT `/components/{code}` | Tạo/sửa/tạm tắt kiến thức, audit | `adaptive_learning.manage` |
| POST/DELETE `/relations` | Thêm/gỡ quan hệ; chống vòng lặp tiên quyết tại backend | manage |
| GET `/tests`, GET `/questions` | Danh mục đề đã xuất bản, câu hỏi và ánh xạ | manage |
| PUT `/question-mappings` | Override hoặc quay lại mapping dạng câu | manage |
| GET `/activities` | Phân trang và kiểm tra nội dung khả dụng | manage |
| GET `/matrix` | Lấy batch tối đa 50 học viên, không gọi profile từng hàng | read |
| GET `/learners/{id}/evidence`, `/decisions` | Bằng chứng và quyết định phân trang | read |
| POST `/simulate` | Kernel thật với đầu vào giả định, không ghi DB | manage |
| GET `/audit` | Nhật ký thay đổi mô hình | manage |

CRUD content mappings hiện hữu giữ nguyên URL/body, bổ sung actor audit. Mutation không có response body trả 204. Không có biến môi trường production mới; vẫn dùng `ADAPTIVE_LEARNING_ENABLED`.

## Kết quả chạy kiểm tra

- `mvn verify -q`: thành công; 464 test, 0 failure/error, 14 skipped. Trong số skipped có 10 test của lớp browser QA chỉ chạy khi bật riêng.
- `pnpm typecheck`: thành công toàn workspace.
- `pnpm build`: thành công toàn workspace; có lượt build lại sau các sửa cuối.
- `scripts/qa-adaptive-learning.mjs`: thành công cho useAuth, hồ sơ tóm tắt, vị trí nút Main, lỗi/empty/disabled và responsive; đây là test fixture có ghi rõ trong source, không phải nguồn screenshot nghiệm thu Studio.
- `scripts/qa-adaptive-studio.mjs`: dùng HTTP Spring thật và PostgreSQL Testcontainers biệt lập. Lượt cuối: 146 screenshot, 7 kiểm tra tương tác, không lỗi runtime/HTTP 500, không tràn ngang toàn trang. Đã chụp lại sau các chỉnh sửa thị giác.
- `scripts/qa-adaptive-main-real.mjs`: thành công với backend/DB biệt lập; thao tác UI start, HTTP save/submit, kiểm tra COMPLETED và cập nhật mastery trên UI.

Ảnh và kết quả máy đọc nằm tại `D:/KLTN/artifacts/adaptive-studio/`. Viewport: 1920×1080, 1536×864, 1366×768, 1280×800, 768×1024, 390×844; mỗi màn Studio có light/dark. Kịch bản QA có tên/ID riêng và DB tự hủy. Không chỉnh dữ liệu học viên thật để tạo biểu đồ.

Ảnh tiêu biểu: [graph desktop](D:/KLTN/artifacts/adaptive-studio/knowledge-1920-light.png), [graph dark](D:/KLTN/artifacts/adaptive-studio/knowledge-1366-dark.png), [ma trận](D:/KLTN/artifacts/adaptive-studio/learners-1366-dark.png), [mobile](D:/KLTN/artifacts/adaptive-studio/knowledge-390-light.png), [Main web](D:/KLTN/artifacts/adaptive-studio/main-real-1366-light.png). Kết quả chi tiết: [Studio](D:/KLTN/artifacts/adaptive-studio/results.json), [vòng luyện tập Main](D:/KLTN/artifacts/adaptive-studio/main-results.json).

Backend local đã cập nhật tại cổng 8081, health `UP`. Flyway xác nhận chỉ áp dụng thêm V125 từ schema V124. Không có bước đồng bộ backend nào còn chờ trước khi dùng Studio trên máy này.

Chạy lại browser QA: bật `ADAPTIVE_STUDIO_UI_QA=true`, chạy Maven test `AdaptiveStudioBrowserQaTests#serveBrowserWorkspace`; script đọc `ready.json`. Chạy các script Node từ frontend với `PLAYWRIGHT_MODULE` trỏ tới Playwright đã cài. Tạo file `done` trong thư mục artifact để đóng server/container sau kiểm tra; harness có timeout 20 phút và không được đóng gói trong ứng dụng production.

## Giới hạn còn được thể hiện rõ trên sản phẩm

- Pipeline hiện chỉ Reading. RAG Tutor, dự báo và lộ trình nhiều bước chưa có backend nên không tạo nút giả.
- Quan hệ kiến thức chưa tham gia chọn bài; mô phỏng không thay đổi điều này.
- Chưa có snapshot mastery sau từng câu. Lịch sử hiển thị snapshot lúc ra quyết định và kết quả bài luyện đã lưu; không nội suy thành biểu đồ lịch sử giả.
- Bằng chứng hiển thị mapping hiện tại. Khi đổi mapping, phải dùng Tính lại bằng chứng để dựng lại năng lực từ bài cũ.
- Confidence là số bằng chứng chuẩn hóa theo 10 câu, chưa phải xác suất được hiệu chuẩn.
- Bộ lọc luyện tập có selector ngoài skill/questionTypes được ghi “Chưa xác minh”; nội dung tham khảo không bị giả thành bài Reading chạy được.
- Quản lý thư viện/học liệu gốc vẫn thuộc module hiện hữu; Studio quản lý liên kết và hoạt động của hệ thống thích ứng.
