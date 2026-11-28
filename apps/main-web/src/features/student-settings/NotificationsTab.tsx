"use client";

import {
  BookOpenText,
  ChartLineUp,
  CheckCircle,
  SpeakerHigh,
  VideoCamera,
} from "@phosphor-icons/react";
import {
  SettingsBanner,
  SettingsRow,
  SettingsSection,
  SettingsSwitch,
} from "./SettingsPrimitives";

export interface NotificationConfig {
  upcomingClassReminder: boolean;
  assignmentDeadlineReminder: boolean;
  gradingCompletedAlert: boolean;
  weeklyProgressDigest: boolean;
  browserSoundAlert: boolean;
}

interface NotificationsTabProps {
  notifications: NotificationConfig;
  saving: boolean;
  saved: boolean;
  error: string;
  onToggle: (key: keyof NotificationConfig) => void;
  onRetryLoad: () => void;
}

export function NotificationsTab({
  notifications,
  saving,
  saved,
  error,
  onToggle,
  onRetryLoad,
}: NotificationsTabProps) {
  return (
    <div className="space-y-6">
      {error ? (
        <SettingsBanner
          tone="error"
          message={error}
          actionLabel="Thử lại"
          onAction={onRetryLoad}
        />
      ) : null}

      {saved ? (
        <SettingsBanner tone="success" message="Đã lưu tùy chọn thông báo." />
      ) : null}

      <SettingsSection
        title="Thông báo học tập"
        description="Các thông báo được lọc và tạo theo đúng tùy chọn này trên máy chủ."
        divided
      >
        <SettingsRow
          icon={<VideoCamera size={16} weight="bold" />}
          htmlFor="notif-upcoming-class"
          title="Lớp học sắp bắt đầu"
          description="Nhắc trước 30 phút so với giờ bắt đầu buổi học và điều hướng thẳng tới lịch lớp học."
          control={
            <SettingsSwitch
              id="notif-upcoming-class"
              label="Lớp học sắp bắt đầu"
              checked={notifications.upcomingClassReminder}
              disabled={saving}
              onChange={() => onToggle("upcomingClassReminder")}
            />
          }
        />

        <SettingsRow
          icon={<BookOpenText size={16} weight="bold" />}
          htmlFor="notif-assignment-due"
          title="Bài tập và hạn nộp"
          description="Thông báo bài tập mới giao, gia hạn thời gian hoặc nhắc hạn nộp trước 24 giờ."
          control={
            <SettingsSwitch
              id="notif-assignment-due"
              label="Bài tập và hạn nộp"
              checked={notifications.assignmentDeadlineReminder}
              disabled={saving}
              onChange={() => onToggle("assignmentDeadlineReminder")}
            />
          }
        />

        <SettingsRow
          icon={<CheckCircle size={16} weight="bold" />}
          htmlFor="notif-grading-done"
          title="Kết quả chấm bài"
          description="Báo ngay khi bài Writing, Speaking hoặc bài tập được TIS hoặc giảng viên công bố điểm."
          control={
            <SettingsSwitch
              id="notif-grading-done"
              label="Kết quả chấm bài"
              checked={notifications.gradingCompletedAlert}
              disabled={saving}
              onChange={() => onToggle("gradingCompletedAlert")}
            />
          }
        />

        <SettingsRow
          icon={<ChartLineUp size={16} weight="bold" />}
          htmlFor="notif-weekly-digest"
          title="Tổng kết học tập hàng tuần"
          description="Nhận bản tóm tắt số bài đã nộp, feedback và reflection vào sáng thứ Hai hàng tuần."
          control={
            <SettingsSwitch
              id="notif-weekly-digest"
              label="Tổng kết học tập hàng tuần"
              checked={notifications.weeklyProgressDigest}
              disabled={saving}
              onChange={() => onToggle("weeklyProgressDigest")}
            />
          }
        />
      </SettingsSection>

      <SettingsSection
        title="Âm thanh & Trải nghiệm trình duyệt"
        description="Thiết lập âm báo khi có thông báo mới xuất hiện lúc bạn đang mở hệ thống."
        divided
      >
        <SettingsRow
          icon={<SpeakerHigh size={16} weight="bold" />}
          htmlFor="notif-browser-sound"
          title="Âm thanh thông báo trên trình duyệt"
          description="Phát âm báo nhẹ khi có thông báo mới (tự động tắt nếu bật Chế độ tập trung)."
          control={
            <SettingsSwitch
              id="notif-browser-sound"
              label="Âm thanh thông báo"
              checked={notifications.browserSoundAlert}
              disabled={saving}
              onChange={() => onToggle("browserSoundAlert")}
            />
          }
        />
      </SettingsSection>
    </div>
  );
}
