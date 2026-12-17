import { percent, type Policy } from "./studio";
export function MasteryPolicyPanel({ policy }: { policy: Policy }) {
  return (
    <section className="as-policy">
      <div>
        <p className="as-eyebrow">Mô hình đang vận hành</p>
        <h2>{policy.modelVersion}</h2>
        <p>
          Tham số chỉ đọc, lấy trực tiếp từ thuật toán backend. Thay đổi trọng
          số cần kiểm định và triển khai phiên bản thuật toán.
        </p>
        <div className="as-formula">
          {policy.modelVersion === "weighted-average-v1"
            ? "p mới = 0,8 × p cũ + 0,2 × kết quả"
            : "p mới = p cũ + α(n) × w(dạng câu) × (đúng ? 1 − g : 1) × (kết quả − p cũ)"}
        </div>
        <p>
          Chỉ số hỗ trợ bằng chứng dựa trên số câu và độ ổn định gần đây, không
          phải xác suất hiệu chuẩn. Dưới 2 câu: chưa đánh giá. Câu bỏ trống
          không cập nhật mastery.
        </p>
        <pre>{JSON.stringify(policy.parameters, null, 2)}</pre>
        <dl>
          <dt>Trọng số trạng thái cũ</dt>
          <dd>
            {policy.retainedWeight == null
              ? "1 − hệ số học hiệu dụng"
              : percent(policy.retainedWeight)}
          </dd>
          <dt>Trọng số bằng chứng mới</dt>
          <dd>
            {policy.evidenceWeight == null
              ? "Thay đổi theo số câu, dạng câu và mức đoán mò"
              : percent(policy.evidenceWeight)}
          </dd>
          <dt>Số câu tối thiểu để xác nhận</dt>
          <dd>{policy.confirmationEvidenceThreshold}</dd>
          <dt>Ngưỡng xét đề xuất</dt>
          <dd>&lt; {percent(policy.threshold)}</dd>
          <dt>Chỉ số hỗ trợ bằng chứng</dt>
          <dd>
            {policy.modelVersion === "weighted-average-v1"
              ? "min(n/10,1) — chỉ báo v1"
              : `min(n/${policy.confidenceEvidenceCap},1) × (0,5 + 0,5 × độ ổn định)`}
          </dd>
          <dt>Quan hệ tiên quyết tham gia chọn bài</dt>
          <dd>{policy.prerequisitesAffectSelection ? "Có" : "Chưa áp dụng"}</dd>
        </dl>
      </div>
      <aside>
        <h2>Quy tắc quyết định</h2>
        <p>{policy.selectionRule}</p>
        <ol>
          <li>Chỉ dùng bài Reading đã chấm và được phép công bố kết quả.</li>
          <li>
            Câu đã trả lời, có ánh xạ mới cập nhật năng lực. Nhiều câu cùng kiến
            thức được cập nhật theo thứ tự.
          </li>
          <li>
            Chưa có bằng chứng hiển thị “—”; prior nội bộ 50% không phải kết quả
            đánh giá.
          </li>
          <li>
            Đề xuất liên kết bài luyện thật. Hoàn thành bài luyện cập nhật năng
            lực và kết quả đề xuất.
          </li>
        </ol>
        <p>
          Chưa hỗ trợ Listening, Writing, Speaking, RAG Tutor, dự báo hoặc lộ
          trình dài hạn. Các dạng câu Reading chỉ là proxy theo ánh xạ, không
          chứng minh nguyên nhân lỗi sai.
        </p>
      </aside>
    </section>
  );
}
