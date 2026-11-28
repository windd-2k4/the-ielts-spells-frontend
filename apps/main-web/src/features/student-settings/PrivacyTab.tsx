"use client";

import {
  FileText,
  Trophy,
  Users,
} from "@phosphor-icons/react";
import type { StudentPortalPreferences } from "@/features/student-hub/studentPortalApi";
import {
  SettingsBanner,
  SettingsRow,
  SettingsSection,
  SettingsSwitch,
} from "./SettingsPrimitives";

interface PrivacyTabProps {
  preferences: StudentPortalPreferences;
  saving: boolean;
  saved: boolean;
  error: string;
  onUpdate: (overrides: Partial<StudentPortalPreferences>) => void;
}

function ScopeBadge({ label }: { label: string }) {
  return (
    <span className="rounded-md border border-slate-200 dark:border-[#3D333F] bg-slate-50 dark:bg-[#19151B] px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-[#BEB2BC]">
      {label}
    </span>
  );
}

export function PrivacyTab({
  preferences,
  saving,
  saved,
  error,
  onUpdate,
}: PrivacyTabProps) {
  return (
    <div className="space-y-6">
      {error ? <SettingsBanner tone="error" message={error} /> : null}
      {saved ? <SettingsBanner tone="success" message="Đã lưu thiết lập quyền riêng tư." /> : null}

      <SettingsSection
        title="Kiểm soát hiển thị & Chia sẻ dữ liệu"
        description="Quy định đối tượng được phép xem mục tiêu học tập, thành tích hoặc bài viết tham khảo của bạn."
        divided
      >
        <SettingsRow
          icon={<Users size={16} weight="bold" />}
          htmlFor="privacy-class-profile"
          title="Hiển thị mục tiêu Band trong lớp học"
          badge={<ScopeBadge label="Phạm vi: Bạn cùng lớp" />}
          description="Khi bật, học viên cùng lớp có thể thấy Band mục tiêu của bạn ở các tính năng cộng đồng lớp học."
          control={
            <SettingsSwitch
              id="privacy-class-profile"
              label="Hiển thị mục tiêu Band trong lớp học"
              checked={preferences.showProfileToClass}
              disabled={saving}
              onChange={(showProfileToClass) => onUpdate({ showProfileToClass })}
            />
          }
        />

        <SettingsRow
          icon={<Trophy size={16} weight="bold" />}
          htmlFor="privacy-leaderboard"
          title="Tham gia bảng thành tích chung"
          badge={<ScopeBadge label="Phạm vi: Bảng xếp hạng" />}
          description="Cho phép hệ thống đưa điểm luyện tập và chuỗi ngày học vào bảng vinh danh khi tính năng này hoạt động."
          control={
            <SettingsSwitch
              id="privacy-leaderboard"
              label="Tham gia bảng thành tích chung"
              checked={preferences.showLeaderboardScore}
              disabled={saving}
              onChange={(showLeaderboardScore) => onUpdate({ showLeaderboardScore })}
            />
          }
        />

        <SettingsRow
          icon={<FileText size={16} weight="bold" />}
          htmlFor="privacy-writing-share"
          title="Cho phép trích dẫn bài làm mẫu ẩn danh"
          badge={<ScopeBadge label="Phạm vi: Giảng viên & Hệ thống" />}
          description="Cho phép giảng viên trích dẫn bài Writing đạt điểm cao làm tài liệu tham khảo sau khi đã ẩn toàn bộ tên và mã học viên."
          control={
            <SettingsSwitch
              id="privacy-writing-share"
              label="Cho phép trích dẫn bài làm mẫu ẩn danh"
              checked={preferences.allowTeacherFeedbackShare}
              disabled={saving}
              onChange={(allowTeacherFeedbackShare) => onUpdate({ allowTeacherFeedbackShare })}
            />
          }
        />
      </SettingsSection>

      <SettingsBanner
        tone="info"
        message="Các thiết lập quyền riêng tư này được lưu trực tiếp trong hồ sơ tùy chọn tài khoản trên máy chủ. Hiện cổng học viên chưa công khai danh sách bạn cùng lớp hay bảng xếp hạng công cộng."
      />
    </div>
  );
}
