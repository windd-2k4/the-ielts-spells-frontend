import {
  BellRinging,
  HourglassMedium,
  UserCheck,
  XCircle,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import type { LeadStatus, PipelineCounts, StatusFilter } from "./types";

interface LeadStageCardsProps {
  counts: PipelineCounts | null;
  activeStatus: StatusFilter;
  onSelectStatus: (next: StatusFilter) => void;
}

export function LeadStageCards({
  counts,
  activeStatus,
  onSelectStatus,
}: LeadStageCardsProps) {
  const cards: Array<{
    status: LeadStatus;
    title: string;
    description: string;
    actionLabel: string;
    icon: ReactNode;
    iconClass: string;
  }> = [
    {
      status: "NEW",
      title: "Mới tiếp nhận",
      description: "Khách vừa gửi yêu cầu, đang chờ liên hệ lần đầu.",
      actionLabel: "Liên hệ khách mới",
      icon: <BellRinging size={15} weight="fill" />,
      iconClass: "bg-primary/10 text-primary",
    },
    {
      status: "CONTACTED",
      title: "Đã liên hệ",
      description: "Đã trao đổi ban đầu, tiếp tục theo dõi nhu cầu học.",
      actionLabel: "Theo dõi chăm sóc",
      icon: <HourglassMedium size={15} weight="duotone" />,
      iconClass: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
    },
    {
      status: "QUALIFIED",
      title: "Đủ điều kiện",
      description:
        counts != null
          ? `${counts.CONVERTED} hồ sơ đã chuyển thành công sang nhập học.`
          : "Sẵn sàng tư vấn lớp phù hợp và chuyển ghi danh.",
      actionLabel: "Xem hồ sơ đủ điều kiện",
      icon: <UserCheck size={15} weight="duotone" />,
      iconClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    },
    {
      status: "LOST",
      title: "Không theo đuổi",
      description: "Hồ sơ tạm ngừng theo dõi hoặc chưa phù hợp thời điểm.",
      actionLabel: "Xem hồ sơ đã đóng",
      icon: <XCircle size={15} weight="duotone" />,
      iconClass: "bg-surface-container text-on-surface-variant",
    },
  ];

  return (
    <section
      aria-label="Phân nhóm trạng thái yêu cầu tư vấn"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:gap-5"
    >
      {cards.map(card => {
        const isActive = activeStatus === card.status;
        const count = counts ? counts[card.status] : null;

        return (
          <div
            key={card.status}
            role="button"
            tabIndex={0}
            aria-pressed={isActive}
            onClick={() => onSelectStatus(isActive ? "ALL" : card.status)}
            onKeyDown={event => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelectStatus(isActive ? "ALL" : card.status);
              }
            }}
            className={`flex cursor-pointer flex-col justify-between rounded-md border bg-surface p-4 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 ${
              isActive
                ? "border-primary bg-surface ring-1 ring-primary/25"
                : "border-outline-variant/60 hover:border-outline-variant"
            }`}
          >
            <div>
              <div className="flex items-center gap-2">
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded ${card.iconClass}`}>
                  {card.icon}
                </span>
                <span className="text-sm font-bold text-on-surface">
                  {card.title} ({count !== null ? count : "—"})
                </span>
              </div>
              <p className="mt-2.5 text-xs leading-5 text-on-surface-variant">
                {card.description}
              </p>
            </div>

            <span className="mt-3.5 inline-flex w-fit items-center text-xs font-bold text-primary hover:underline">
              {isActive ? "Đang lọc · Bấm để hiện tất cả" : card.actionLabel}
            </span>
          </div>
        );
      })}
    </section>
  );
}
