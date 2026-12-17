"use client";

import Link from "next/link";

import {
  Bell,
  BookOpenText,
  Lock,
  ShieldCheck,
  Sliders,
  User,
} from "@phosphor-icons/react";
import type { ComponentType } from "react";

export type SettingsTabId =
  | "profile"
  | "subscriptions"
  | "security"
  | "preferences"
  | "notifications"
  | "privacy";

interface SidebarItem {
  id: SettingsTabId;
  label: string;
  icon: ComponentType<{ size?: number; weight?: "regular" | "fill" | "bold" }>;
}

const SIDEBAR_GROUPS: Array<{ group: string; items: SidebarItem[] }> = [
  {
    group: "TÀI KHOẢN",
    items: [
      { id: "profile", label: "Hồ sơ cá nhân", icon: User },
      { id: "subscriptions", label: "Khóa học & Gói học", icon: BookOpenText },
      { id: "security", label: "Bảo mật tài khoản", icon: Lock },
    ],
  },
  {
    group: "TRẢI NGHIỆM",
    items: [
      { id: "preferences", label: "Tùy chọn luyện thi", icon: Sliders },
      { id: "notifications", label: "Thông báo", icon: Bell },
      { id: "privacy", label: "Quyền riêng tư", icon: ShieldCheck },
    ],
  },
];

export const ALL_SETTINGS_TAB_IDS: SettingsTabId[] = SIDEBAR_GROUPS.flatMap((g) =>
  g.items.map((item) => item.id),
);

interface SettingsSidebarProps {
  activeTab: SettingsTabId;
  onSelectTab: (tab: SettingsTabId) => void;
  hasUnsavedProfileChanges?: boolean;
}

export function SettingsSidebar({
  activeTab,
  onSelectTab,
  hasUnsavedProfileChanges = false,
}: SettingsSidebarProps) {
  return (
    <>
      <Link href="/student/settings/ai-connections" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline md:hidden">Kết nối AI cá nhân</Link>
      {/* Mobile / Tablet horizontal scroll tabs */}
      <nav
        aria-label="Danh mục cài đặt tài khoản"
        className="md:hidden w-full max-w-full overflow-x-auto pb-1"
      >
        <div className="flex w-max min-w-full gap-1.5 border-b border-slate-200 dark:border-[#3D333F] pb-3">
          {SIDEBAR_GROUPS.flatMap((g) => g.items).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[#FDF2F6] text-[#9E355A] dark:bg-[#BE4F74]/20 dark:text-[#F4A6BE]"
                    : "text-slate-600 dark:text-[#BEB2BC] hover:bg-slate-100 dark:hover:bg-[#2C2630]"
                }`}
              >
                <Icon size={15} weight={active ? "fill" : "regular"} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Desktop sticky sidebar */}
      <aside className="hidden md:block w-[248px] shrink-0">
        <div className="sticky top-24 space-y-6">
          <Link href="/student/settings/ai-connections" className="flex min-h-11 items-center px-3 text-sm font-semibold underline">Kết nối AI cá nhân</Link>
          <nav aria-label="Danh mục cài đặt tài khoản" className="space-y-5">
            {SIDEBAR_GROUPS.map((group) => (
              <div key={group.group} className="space-y-1.5">
                <p className="px-3 text-[11px] font-bold tracking-[0.08em] text-slate-400 dark:text-[#7D707B] uppercase">
                  {group.group}
                </p>
                <ul className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          aria-current={active ? "page" : undefined}
                          onClick={() => onSelectTab(item.id)}
                          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-[13px] transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BE4F74]/40 ${
                            active
                              ? "bg-[#FDF2F6] text-[#9E355A] font-semibold dark:bg-[#BE4F74]/20 dark:text-[#F4A6BE]"
                              : "text-slate-600 dark:text-[#BEB2BC] font-medium hover:bg-slate-100/80 dark:hover:bg-[#26202A] hover:text-slate-900 dark:hover:text-[#F5F0F3]"
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon size={16} weight={active ? "fill" : "regular"} />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.id === "profile" && hasUnsavedProfileChanges ? (
                            <span
                              className="h-2 w-2 rounded-full bg-amber-500 shrink-0"
                              title="Có thay đổi chưa lưu"
                            />
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>

          <div className="px-3 pt-4 border-t border-slate-200/80 dark:border-[#3D333F] text-xs text-slate-500 dark:text-[#91858F] leading-relaxed">
            <p>Cần hỗ trợ tài khoản?</p>
            <a
              href="mailto:support@theieltsspells.vn"
              className="mt-0.5 inline-block font-semibold text-[#9E355A] dark:text-[#E17A9B] hover:underline"
            >
              support@theieltsspells.vn
            </a>
          </div>
        </div>
      </aside>
    </>
  );
}
