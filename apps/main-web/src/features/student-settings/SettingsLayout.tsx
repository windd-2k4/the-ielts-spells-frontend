"use client";

import Link from "next/link";
import { CaretRight } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { SettingsSidebar, type SettingsTabId } from "./SettingsSidebar";

interface SettingsLayoutProps {
  activeTab: SettingsTabId;
  onSelectTab: (tab: SettingsTabId) => void;
  hasUnsavedProfileChanges?: boolean;
  children: ReactNode;
}

export function SettingsPageHeader() {
  return (
    <header className="space-y-1.5 pb-6 border-b border-slate-200/80 dark:border-[#3D333F]">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#A99CA5]">
        <Link href="/student" className="hover:text-slate-900 dark:hover:text-[#F5F0F3] transition-colors">
          Góc học tập
        </Link>
        <CaretRight size={12} weight="bold" aria-hidden="true" />
        <span className="font-medium text-slate-700 dark:text-[#E5DCE1]">Cài đặt tài khoản</span>
      </nav>
      <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F5F0F3]">
        Cài đặt tài khoản
      </h1>
      <p className="text-xs sm:text-[13px] text-slate-500 dark:text-[#A99CA5]">
        Quản lý hồ sơ học viên, khóa học, bảo mật đăng nhập và trải nghiệm luyện thi IELTS.
      </p>
    </header>
  );
}

export function SettingsLayout({
  activeTab,
  onSelectTab,
  hasUnsavedProfileChanges = false,
  children,
}: SettingsLayoutProps) {
  return (
    <div className="w-full [font-family:var(--font-body)] text-slate-900 dark:text-[#F5F0F3] pb-12 overflow-x-clip">
      <div className="mx-auto w-full max-w-[1120px] px-1.5 sm:px-6 space-y-5 sm:space-y-7">
        <SettingsPageHeader />

        <div className="flex flex-col md:flex-row gap-6 lg:gap-10 items-start">
          <SettingsSidebar
            activeTab={activeTab}
            onSelectTab={onSelectTab}
            hasUnsavedProfileChanges={hasUnsavedProfileChanges}
          />

          <div className="w-full min-w-0 flex-1 max-w-[780px] space-y-6">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SettingsLoadingSkeleton() {
  return (
    <div
      className="w-full [font-family:var(--font-body)] pb-12 animate-pulse"
      role="status"
      aria-label="Đang tải cài đặt tài khoản"
    >
      <div className="mx-auto w-full max-w-[1120px] px-4 sm:px-6 space-y-7">
        <div className="space-y-2 pb-6 border-b border-slate-200 dark:border-[#3D333F]">
          <div className="h-3.5 w-36 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-7 w-56 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-4 w-80 max-w-full rounded bg-slate-100 dark:bg-slate-800/60" />
        </div>

        <div className="flex flex-col md:flex-row gap-6 lg:gap-10 items-start">
          <div className="hidden md:block w-[248px] shrink-0 space-y-2">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-9 rounded-lg bg-slate-100 dark:bg-slate-800/60" />
            ))}
          </div>
          <div className="w-full flex-1 max-w-[780px] space-y-5">
            <div className="h-28 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
            <div className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
            <div className="h-64 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
          </div>
        </div>
      </div>
    </div>
  );
}
