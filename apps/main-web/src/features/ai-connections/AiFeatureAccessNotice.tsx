"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { AiAccessFeature, AiAccessUsage, AiBusinessAccessStatus } from "@ielts/contracts";

export function AiFeatureAccessNotice({ feature }: { feature: AiAccessFeature }) {
  return <AccessNotice path={`/student/ai/status/${feature}`} />;
}
export function AiAssessmentAccessNotice({ attemptId, skill, examiner = false }: { attemptId: string; skill: "writing" | "speaking"; examiner?: boolean }) {
  return <AccessNotice path={`/student/${skill}/attempts/${attemptId}/${examiner ? "examiner-ai-access" : "ai-access"}`} />;
}
function AccessNotice({ path }: { path: string }) {
  const [data, setData] = useState<{ access: AiBusinessAccessStatus; usage: AiAccessUsage } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true; setData(null); setError("");
    void Promise.all([apiFetch<AiBusinessAccessStatus>(path), apiFetch<AiAccessUsage>("/student/ai/usage")])
      .then(([access, usage]) => { if (active) setData({ access, usage }); })
      .catch(() => { if (active) setError("Chưa kiểm tra được nguồn AI. Tải lại trang hoặc mở Kết nối AI."); });
    return () => { active = false; };
  }, [path]);
  const grading = data?.access.feature === "WRITING_SELF" || data?.access.feature === "SPEAKING_SELF";
  const blocked = data?.access.reason === "DATA_CONSENT_REQUIRED" ? "Cần đồng ý gửi loại dữ liệu này."
    : data?.access.reason === "MODEL_NOT_SUPPORTED" ? "Model chưa được duyệt cho dữ liệu này."
    : data?.access.reason === "MIGRATION_DISABLED" ? "Kết nối cá nhân của chức năng đang tạm dừng."
    : data?.access.reason === "CREDENTIAL_CHANGED" ? "Khóa đã thay đổi; hãy chọn lại nguồn và quyền gửi dữ liệu."
    : "Chưa đủ điều kiện dùng nguồn AI đã chọn. Kiểm tra kết nối và quyền gửi dữ liệu.";
  return <aside aria-label="Nguồn và hạn mức AI" role={error || data && !data.access.ready ? "status" : undefined}>
    <small>{error || (!data ? "Đang kiểm tra cài đặt AI…" : <>
      Nguồn cho yêu cầu tiếp theo: {data.access.source === "PERSONAL" ? "Khóa cá nhân" : "Khóa hệ thống"}.
      {data.access.official && " Đây là nghiệp vụ chính thức, chỉ dùng khóa hệ thống."}
      {grading && data.access.ready && (data.access.source === "PERSONAL" ? " Không trừ lượt Pro. Nhà cung cấp có thể tính phí." : " Dùng hạn mức Pro tuần này.")}
      {data.access.model && ` Model tự chọn: ${data.access.model}.`}
      {!data.access.ready && ` ${blocked}`}
      {!grading && ` Hạn mức nội bộ đã ghi nhận: ${data.usage.requestsToday}/${data.usage.dailyRequestLimit} lượt hôm nay.`}
      {!grading && " Hạn mức và phí nhà cung cấp áp dụng riêng. Quyền gửi âm thanh và hình ảnh được kiểm tra theo nội dung."}
    </>)} </small><Link href="/student/settings/ai-connections">Kết nối AI</Link>
  </aside>;
}
