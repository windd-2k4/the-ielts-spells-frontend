import {
  CheckCircle,
  PhoneCall,
  UserCheck,
  UserPlus,
  Warning,
} from "@phosphor-icons/react";
import type { ConsultingLead } from "../AdmissionsLeads";
import type { LeadStatus } from "./types";

interface LeadNextActionProps {
  lead: ConsultingLead;
  busy?: boolean;
  onStatus: (id: string, next: LeadStatus) => void | Promise<void>;
  onConvert: (lead: ConsultingLead) => void;
  onOpenDetail: (lead: ConsultingLead) => void;
}

export function LeadNextAction({
  lead,
  busy = false,
  onStatus,
  onConvert,
  onOpenDetail,
}: LeadNextActionProps) {
  if (lead.status === "NEW") {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => void onStatus(lead.id, "CONTACTED")}
        className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/10 disabled:opacity-50"
      >
        <Warning size={14} weight="fill" className="text-amber-600 dark:text-amber-400" />
        <span>Liên hệ lần đầu</span>
      </button>
    );
  }

  if (lead.status === "CONTACTED") {
    return (
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => void onStatus(lead.id, "QUALIFIED")}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-outline-variant/65 bg-surface px-2.5 text-xs font-semibold text-on-surface transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50"
        >
          <UserCheck size={14} className="text-primary" />
          <span>Xác nhận phù hợp</span>
        </button>
        {!lead.preferredContactAt && (
          <button
            type="button"
            onClick={() => onOpenDetail(lead)}
            title="Xem hồ sơ để đặt lịch tư vấn"
            className="inline-flex h-8 items-center rounded-md px-1.5 text-xs font-semibold text-on-surface-variant hover:bg-surface-container hover:text-primary"
          >
            <PhoneCall size={14} />
          </button>
        )}
      </div>
    );
  }

  if (lead.status === "QUALIFIED") {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => onConvert(lead)}
        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        <UserPlus size={14} weight="bold" />
        <span>Tạo ghi danh</span>
      </button>
    );
  }

  if (lead.status === "CONVERTED") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
        <CheckCircle size={14} weight="fill" />
        <span>Đã nhập học</span>
      </span>
    );
  }

  return (
    <span className="text-xs font-medium text-on-surface-variant">
      Đã kết thúc theo dõi
    </span>
  );
}
