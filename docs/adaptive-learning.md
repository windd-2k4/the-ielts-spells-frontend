# Adaptive Learning trong luồng học viên

- Management: Tuyển sinh & học viên → hồ sơ → **Học tập thích ứng**.
- Main: **AI đề xuất & Lỗi sai** nằm ngay trong nhóm **Tất cả / Cần làm / Đã xong**. Chọn mục này để xem đánh giá; các mục còn lại giữ danh sách Bài tập cũ.

Không có menu Adaptive riêng, mock runtime, thông số BKT/RAG giả hoặc nút thông báo thành công giả. Bản đồ kiến thức và trình sửa học liệu hiện có được nhúng vào hồ sơ. Cấu hình học liệu là dùng chung, không phải bản sao theo từng học viên.

Hồ sơ hiển thị kỹ năng đã có bằng chứng, số câu sai/đã trả lời được theo dõi, tối đa 20 câu sai gần nhất, bài ưu tiên và 20 đề xuất gần nhất. Main mở kết quả bài gốc để xem đáp án/giải thích theo quyền công bố của bài. Mức thành thạo chỉ là ước lượng Reading, không phải band IELTS hoặc chẩn đoán nguyên nhân lỗi bằng LLM.

Admin được chọn học liệu đang hoạt động cho kỹ năng học viên đã có bằng chứng và nhập hướng dẫn. Lệnh này thay thế đề xuất đang ưu tiên. Lần nộp Reading tiếp theo có thể tạo đề xuất tự động mới. Tuyển sinh chỉ đọc, không sửa mapping/can thiệp/tính lại.

**Làm mới** tự đồng bộ các bài Reading đã chấm, được công bố, kể cả bài làm trước khi bật tính năng. **Tính lại từ bằng chứng** dựng lại trạng thái theo mapping hiện tại, giữ lịch sử đề xuất. Không suy ra hoàn thành từ click: **Luyện tập ngay** chọn đề phù hợp đã xuất bản, tạo/tiếp tục attempt và gắn với đề xuất. Nộp/chấm attempt đó mới ghi hoàn thành cùng mastery trước/sau. Tải lại khôi phục bằng chứng nếu listener từng bị gián đoạn. Bài giáo viên chưa cho xem kết quả không được nhập.

## API và cấu hình

Yêu cầu backend cùng phiên bản và migration **V122 + V124**. `ADAPTIVE_LEARNING_ENABLED` mặc định bật; có thể cấu hình `false` để tạm tắt. Không có biến môi trường frontend mới.

Các API bổ sung:

- `POST /api/v1/student/adaptive-learning/refresh` và `POST /api/v1/admin/adaptive-learning/learners/{id}/refresh`: nhập bằng chứng từ kết quả Reading được công bố.
- `POST /api/v1/student/adaptive-learning/recommendations/{id}/start`: chọn đề thật và trả `{attemptId, href}`; learner ID lấy từ JWT, không nhận từ client.

- `GET /api/v1/student/adaptive-learning/profile`: lấy hồ sơ của JWT subject, không nhận learner ID từ client.
- `POST /api/v1/admin/adaptive-learning/learners/{id}/interventions`: `{contentMappingId, reason}`; quyền `adaptive_learning.manage`.
- `POST /api/v1/admin/adaptive-learning/learners/{id}/recalculate`: quyền `adaptive_learning.manage`.

API admin profile, knowledge map, content mappings và student accept được tái sử dụng. Profile bổ sung `recentMistakes`; mỗi mục lịch sử có `href`, `decisionSource`, `acceptedAt`, `practiceAttemptId`, `completedAt`, `masteryBefore`, `masteryAfter`. Các trạng thái loading, lỗi/thử lại, rỗng và tính năng tạm tắt hiển thị riêng.

## Kiểm tra

`pnpm typecheck`, `pnpm build`.

`PLAYWRIGHT_MODULE=<đường dẫn playwright/index.mjs> node scripts/qa-adaptive-learning.mjs` chạy giao diện hai web trên localhost:5174 và localhost:3000 bằng dữ liệu fixture trong trình duyệt. Mọi request nghiệp vụ được chặn; không ghi tài khoản/DB thật. Script kiểm tra admin/tuyển sinh, can thiệp/tính lại/thêm học liệu, accept, lỗi/thử lại, rỗng/tắt, kích thước desktop/mobile/landscape và chụp ảnh vào `D:/KLTN/artifacts/adaptive-learning`.

V124 bổ sung mapping mặc định cho các dạng câu Reading phổ biến. Đề xuất tự động chỉ ưu tiên kỹ năng có mastery dưới 75%. Học liệu dạng tài liệu/mẫu bài vẫn là đường dẫn tham khảo; chỉ đề Reading có attempt được theo dõi kết quả hoàn thành. Không thêm BKT hay chatbot RAG giả.

## Auth Management và kiểm thử hồi quy

AuthProvider duy nhất nằm trong main.tsx, bao ngoài RouterProvider. sessionContext.ts chỉ sở hữu Context/hook; AuthProvider.tsx chỉ xuất component. AuthContext.tsx giữ API import cũ để không thay đổi các màn hình nghiệp vụ hoặc quyền truy cập. Context không bị tạo lại khi Vite hot-update component provider/trang lazy.

Script QA kiểm tra tải trực tiếp, HMR provider, HMR module xuất hook, tải lại trang và luồng hồ sơ/đề xuất. Các chỉnh sửa comment tạm thời được khôi phục chỉ khi file vẫn đúng nội dung của phép thử, không ghi đè thay đổi đồng thời. Phần backend có kiểm thử HTTP thực qua MockMvc và PostgreSQL: refresh → start → GET lượt làm → PUT đáp án → submit → result → refresh; xác nhận outcome, owner, idempotency và quyền xem điểm. Không sửa điểm của tài khoản người dùng để thử nghiệm.
