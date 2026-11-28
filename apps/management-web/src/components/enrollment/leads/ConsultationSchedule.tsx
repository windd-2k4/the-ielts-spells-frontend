import { CalendarCheck, Clock, Envelope, Info, Phone } from "@phosphor-icons/react";
import type { Course } from "../../../academic-types";
import type { ConsultingLead } from "../AdmissionsLeads";
import { LeadNextAction } from "./LeadNextAction";
import {
  dateTimeFormatter,
  getInitials,
  STAGE_INDICATOR,
  STAGE_LABELS,
  type LeadStatus,
} from "./types";

interface ConsultationScheduleProps {
  leads: ConsultingLead[];
  courseMap: Map<string, Course>;
  loading: boolean;
  error: string;
  busyId: string | null;
  onStatus: (id: string, next: LeadStatus) => void | Promise<void>;
  onConvert: (lead: ConsultingLead) => void;
  onOpenDetail: (lead: ConsultingLead) => void;
  onRetry: () => void;
}

export function ConsultationSchedule({
  leads,
  courseMap,
  loading,
  error,
  busyId,
  onStatus,
  onConvert,
  onOpenDetail,
  onRetry,
}: ConsultationScheduleProps) {
  const scheduledLeads = leads
    .filter(lead => Boolean(lead.preferredContactAt))
    .sort(
      (a, b) =>
        new Date(a.preferredContactAt!).getTime() - new Date(b.preferredContactAt!).getTime()
    );

  const unscheduledActiveLeads = leads.filter(
    lead => !lead.preferredContactAt && !["CONVERTED", "LOST"].includes(lead.status)
  );

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-error/30 bg-error-container/15 px-4 py-3 text-xs font-semibold text-error"
      >
        <span>{error}</span>
        <button
          type="button"
          onClick={onRetry}
          className="rounded border border-error/30 bg-surface px-3 py-1.5 text-xs font-bold"
        >
          Thử lại
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="h-20 animate-pulse rounded-md border border-outline-variant/50 bg-surface" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Honest backend capability notice */}
      <div className="flex items-start gap-2.5 rounded-md border border-outline-variant/60 bg-surface px-4 py-3 text-xs text-on-surface-variant">
        <Info size={16} className="mt-0.5 shrink-0 text-primary" />
        <span>
          Danh sách dưới đây hiển thị các yêu cầu có mốc <strong>giờ hẹn liên hệ</strong> thực tế từ hồ sơ. Hệ thống
          hiện chưa có API tạo hoặc dời lịch hẹn tư vấn riêng (`lead_contact_logs`), nên các thay đổi thời gian hẹn cần
          được bổ sung từ backend.
        </span>
      </div>

      {/* Scheduled Consultations */}
      <section aria-labelledby="scheduled-consultations-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 id="scheduled-consultations-heading" className="text-sm font-bold text-on-surface">
            Khách đã chọn giờ tư vấn ({scheduledLeads.length})
          </h3>
        </div>

        {scheduledLeads.length === 0 ? (
          <div className="rounded-md border border-outline-variant/60 bg-surface px-5 py-10 text-center">
            <CalendarCheck size={24} className="mx-auto text-on-surface-variant" />
            <p className="mt-2 text-sm font-semibold text-on-surface">
              Chưa có khách nào đặt khung giờ hẹn cụ thể
            </p>
            <p className="mt-1 text-xs text-on-surface-variant">
              Khi khách đăng ký chọn giờ liên hệ (`preferredContactAt`), lịch hẹn sẽ tự động xuất hiện tại đây.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-md border border-outline-variant/60 bg-surface">
            <div className="divide-y divide-outline-variant/40">
              {scheduledLeads.map(lead => {
                const meta = STAGE_INDICATOR[lead.status];
                const course = lead.interestedCourseId ? courseMap.get(lead.interestedCourseId) : undefined;
                const isPast = new Date(lead.preferredContactAt!).getTime() < Date.now();

                return (
                  <div
                    key={lead.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border text-xs font-bold ${meta.avatarClass}`}
                      >
                        {getInitials(lead.fullName)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(lead)}
                            className="text-sm font-bold text-primary hover:underline"
                          >
                            {lead.fullName}
                          </button>
                          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textClass}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                            {STAGE_LABELS[lead.status]}
                          </span>
                          {isPast && !["CONVERTED", "LOST"].includes(lead.status) && (
                            <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              Đã qua giờ hẹn
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-on-surface-variant">
                          <span className="inline-flex items-center gap-1 font-semibold text-on-surface">
                            <Clock size={13} className="text-primary" />
                            {dateTimeFormatter.format(new Date(lead.preferredContactAt!))}
                          </span>
                          {lead.phone && (
                            <a href={`tel:${lead.phone}`} className="inline-flex items-center gap-1 hover:text-primary">
                              <Phone size={13} /> {lead.phone}
                            </a>
                          )}
                          {lead.email && (
                            <a href={`mailto:${lead.email}`} className="inline-flex items-center gap-1 hover:text-primary">
                              <Envelope size={13} /> {lead.email}
                            </a>
                          )}
                          {course && <span>Khóa: {course.name}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <LeadNextAction
                        lead={lead}
                        busy={busyId === lead.id}
                        onStatus={onStatus}
                        onConvert={onConvert}
                        onOpenDetail={onOpenDetail}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Active Unscheduled Leads Waiting for Contact */}
      <section aria-labelledby="unscheduled-leads-heading" className="space-y-3">
        <h3 id="unscheduled-leads-heading" className="text-sm font-bold text-on-surface">
          Hồ sơ đang mở chưa có giờ hẹn ({unscheduledActiveLeads.length})
        </h3>

        {unscheduledActiveLeads.length === 0 ? (
          <p className="text-xs text-on-surface-variant">Không có hồ sơ đang mở nào thiếu giờ hẹn.</p>
        ) : (
          <div className="overflow-hidden rounded-md border border-outline-variant/60 bg-surface">
            <div className="divide-y divide-outline-variant/40">
              {unscheduledActiveLeads.map(lead => {
                const meta = STAGE_INDICATOR[lead.status];
                return (
                  <div
                    key={lead.id}
                    className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border text-[11px] font-bold ${meta.avatarClass}`}
                      >
                        {getInitials(lead.fullName)}
                      </span>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(lead)}
                          className="text-xs font-bold text-primary hover:underline"
                        >
                          {lead.fullName}
                        </button>
                        <p className="mt-0.5 text-[11px] text-on-surface-variant">
                          {STAGE_LABELS[lead.status]} · {lead.phone || lead.email || "Chưa có liên hệ"} · Band mục
                          tiêu: {lead.targetBand ?? "Chưa rõ"}
                        </p>
                      </div>
                    </div>

                    <LeadNextAction
                      lead={lead}
                      busy={busyId === lead.id}
                      onStatus={onStatus}
                      onConvert={onConvert}
                      onOpenDetail={onOpenDetail}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
