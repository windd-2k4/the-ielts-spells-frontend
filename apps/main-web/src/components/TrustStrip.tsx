"use client";

import ScrollReveal from "./ScrollReveal";
import { Users, GraduationCap, Trophy, ChalkboardTeacher } from "@phosphor-icons/react";
import { useLandingSection } from "./LandingContentProvider";

const METRICS = [
  {
    icon: Users,
    value: "100+",
    label: "Học viên mới / tháng",
    subtext: "Hệ thống học viên tăng trưởng đều đặn",
  },
  {
    icon: GraduationCap,
    value: "88%",
    label: "Hoàn thành mục tiêu",
    subtext: "Đạt band cam kết sau lộ trình",
  },
  {
    icon: Trophy,
    value: "9.0",
    label: "Band điểm cao nhất",
    subtext: "Nhiều học viên đạt 8.0 - 9.0 Listening/Reading",
  },
  {
    icon: ChalkboardTeacher,
    value: "5+",
    label: "Giảng viên bố cuLTS 8.0+",
    subtext: "100% có chứng chỉ sư phạm quốc tế",
  },
];

export default function TrustStrip() {
  const content = useLandingSection("statistics");
  const iconMap = { users: Users, graduation: GraduationCap, trophy: Trophy, teacher: ChalkboardTeacher };
  const metrics = content?.items?.length
    ? content.items.filter(item => item.enabled).map(item => ({
        ...item,
        rawValue: item.value,
        label: item.title,
        subtext: item.description,
        icon: iconMap[item.icon as keyof typeof iconMap] ?? Trophy,
      }))
    : METRICS.map(metric => ({ ...metric, rawValue: metric.value, prefix: "", suffix: "" }));
  return (
    <section className="py-12 bg-[#1E1B18] text-white border-y border-[#38332E]">
      <div className="lp-container">
        <ScrollReveal>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 divide-y md:divide-y-0 md:divide-x divide-white/10">
            {metrics.map((metric, idx) => {
              const IconComp = metric.icon;
              const metricId = "id" in metric && typeof metric.id === "string" ? metric.id : "";
              return (
                <div
                  key={metricId || idx}
                  data-cms-path={metricId ? `statistics.items.${metricId}` : undefined}
                  data-cms-label="Chỉ số"
                  className={`text-center space-y-2 ${idx > 0 ? "pt-6 md:pt-0 md:pl-6" : ""}`}
                >
                  <div className="inline-flex p-3 rounded-2xl bg-[#FEF9C3]/10 text-[#F5C842] mb-1">
                    <IconComp size={28} weight="duotone" />
                  </div>
                  <p className="font-display text-3xl sm:text-4xl font-extrabold text-[#F5C842]">
                    <span>{metric.prefix}</span>
                    <span data-cms-path={metricId ? `statistics.items.${metricId}.value` : undefined} data-cms-label="Giá trị chỉ số">{metric.rawValue}</span>
                    <span>{metric.suffix}</span>
                  </p>
                  <p data-cms-path={metricId ? `statistics.items.${metricId}.title` : undefined} data-cms-label="Nhãn chỉ số" className="text-sm font-semibold text-white/90">{metric.label}</p>
                  <p data-cms-path={metricId ? `statistics.items.${metricId}.description` : undefined} data-cms-label="Mô tả chỉ số" className="text-xs text-white/60">{metric.subtext}</p>
                </div>
              );
            })}
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
