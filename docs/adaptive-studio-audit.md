> Tài liệu lịch sử trước 4a/4b, không mô tả UI hoặc mô hình hiện tại. Xem [nghiệm thu hiện tại](adaptive-studio-acceptance.md) và [báo cáo 4b](D:/KLTN/artifacts/phase4b/review.md). Danh sách màn/quy tắc bên dưới chỉ là baseline cũ.

# Adaptive Learning Studio — audit và hướng triển khai

## Nguồn và ranh giới

Khảo sát `adaptivelearning`, `testing.AdaptiveReadingPractice`, migration V086/V122/V124, DTO/controller, hồ sơ học viên, auth và navigation hiện tại. Giữ nguyên các thay đổi đang có trong worktree. Không sửa finance, billing, payment, hóa đơn hoặc cấu hình liên quan.

Mô hình hiện dùng weighted-average-v1: `p mới = 0.8 × p cũ + 0.2 × đúng/sai`; confidence là `min(n/10,1)`; đề xuất chọn mastery thấp nhất dưới 0.75, sau đó priority học liệu. Đây không phải BKT/DKT/IRT. Quan hệ SUPPORTS/PREREQUISITE được lưu nhưng chưa chi phối suy luận. Không thêm scoring, lộ trình hoặc ngưỡng phân loại khác để phục vụ thiết kế.

Backend có graph đọc, content mapping CRUD, trạng thái năng lực, payload bằng chứng, history recommendation, start practice/completion và baseline/outcome. Chưa có UI quản trị KC/quan hệ/câu hỏi, audit mô hình, evidence phân trang, ma trận nhiều học viên và simulator dùng calculation engine. Lịch sử recommendation có snapshot thực; không tự dựng chuỗi mastery theo từng câu cho quá khứ khi snapshot đó không được lưu.

## Phân tích ảnh TO-BE

1. **Neo4j Studio**: canvas là vùng chính; explorer hẹp bên trái, inspector bên phải; toolbar thao tác theo ngữ cảnh, zoom/fit/minimap và search-focus. Áp dụng đúng cấu trúc ba vùng, không sao chép dữ liệu hoặc dùng màu mastery trong graph toàn hệ thống.
2. **Enterprise master–detail**: bảng hàng dày đặc, hành động trên toolbar, inspector chia nhóm. Áp dụng cho KC, học liệu, bằng chứng và đề xuất; không rải field kỹ thuật trên danh sách.
3. **Learning analytics**: heatmap là bề mặt so sánh chính, biểu đồ bổ sung phục vụ diễn giải. Chỉ dùng dữ liệu đã lưu; không triển khai forecast giả hoặc tính mastery tổng hợp chưa được định nghĩa.
4. **Knowledge analysis matrix**: header/định danh sticky, thứ tự hàng có ý nghĩa, mỗi ô có số và legend. Dùng phần trăm mastery, không đổi sang band IELTS; chưa đánh giá là dấu gạch ngang.
5. **Activity log**: chi tiết và lịch sử nằm song song, log có thời điểm và thay đổi trước/sau. Audit mới chỉ ghi các thao tác kể từ khi chức năng được triển khai.
6. **Learning paths workspace**: danh sách và vùng nội dung đồng bộ lựa chọn. Hệ thống hiện chỉ có một đề xuất ACTIVE, nên trình bày hàng đợi/trạng thái thực thay vì cây lộ trình hư cấu.
7. **Simulator**: rail điều khiển riêng, vùng kết quả lớn với trace/chart/table. Chạy kernel backend hiện tại, không ghi vào state/evidence/recommendation thật; tham số production chỉ đọc.

Không có ảnh AS-IS mới được gắn nhãn trong nhóm bảy ảnh này; dùng giao diện hiện hành và ảnh kiểm tra trước đó làm baseline, ghi rõ nguồn khi báo cáo.

## Kiến trúc thông tin

Management có mục riêng `/adaptive-learning`: Tổng quan, Bản đồ kiến thức, Đơn vị kiến thức, Ánh xạ/hoạt động, Học viên/ma trận, Bằng chứng, Đề xuất, Mô phỏng, Nhật ký. Hồ sơ học viên giữ tóm tắt và deep link theo learner ID; không nhúng editor mô hình toàn hệ thống. Main web giữ mục AI trong Bài tập.

Đọc theo quyền `student.profile.read` đang có; sửa mô hình/simulator/audit theo `adaptive_learning.manage` (Admin). Không tự cấp quyền đọc toàn bộ học viên cho Teacher/Student. Chỉ hiển thị Reading vì pipeline hiện tại chỉ hỗ trợ Reading.

## Thiết kế và kiểm chứng

Giữ thương hiệu burgundy; semantic tokens cho đạt ngưỡng/cần củng cố/chưa đánh giá. Body 13–14px, hàng 40–44px, inspector 300–340px, explorer 180–220px; panel phẳng, border nhẹ, radius 6–8px. Các rail thu gọn; scroll nội bộ, không tràn toàn trang. Bảng thay thế luôn có cho graph/heatmap.

Không bổ sung framework frontend hoặc thư viện biểu đồ nếu SVG/CSS/React hiện tại đáp ứng. Không thêm dependency chỉ để sao chép phong cách. Kiểm tra các viewport 1920×1080, 1536×864, 1366×768, 1280×800, 768×1024, 390×844, light/dark; chụp ảnh, đối chiếu và sửa trước khi nghiệm thu. Acceptance/report sẽ chỉ đánh dấu tính năng có bằng chứng đã chạy.
