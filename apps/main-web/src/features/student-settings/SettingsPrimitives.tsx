"use client";

import type { ReactNode } from "react";
import { CheckCircle, Info, WarningCircle } from "@phosphor-icons/react";

export const SETTINGS_INPUT_CLS =
  "w-full h-10 rounded-lg border border-slate-200 dark:border-[#3D333F] bg-white dark:bg-[#19151B] px-3.5 text-[13px] font-medium text-slate-900 dark:text-[#F5F0F3] placeholder:text-slate-400 outline-none focus:border-[#BE4F74] focus:ring-2 focus:ring-[#BE4F74]/15 transition-colors";

export const SETTINGS_READONLY_CLS =
  "w-full h-10 rounded-lg border border-slate-200 dark:border-[#3D333F] bg-slate-50 dark:bg-[#1D1820] px-3.5 flex items-center text-[13px] font-medium text-slate-600 dark:text-[#BEB2BC] truncate";

export const SETTINGS_PRIMARY_BTN_CLS =
  "h-9 inline-flex items-center justify-center gap-2 rounded-lg bg-[#BE4F74] hover:bg-[#A83E5E] px-4 text-[13px] font-semibold text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed";

export const SETTINGS_SECONDARY_BTN_CLS =
  "h-9 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-[#3D333F] bg-white dark:bg-[#221E24] hover:bg-slate-50 dark:hover:bg-[#2C2630] px-3.5 text-[13px] font-medium text-slate-700 dark:text-[#E5DCE1] transition-colors disabled:opacity-50 disabled:cursor-not-allowed";

interface SettingsSectionProps {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  divided?: boolean;
}

export function SettingsSection({
  title,
  description,
  action,
  children,
  divided = false,
}: SettingsSectionProps) {
  return (
    <section className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-[#F5F0F3]">{title}</h2>
          {description ? (
            <p className="text-xs text-slate-500 dark:text-[#A99CA5] mt-0.5">{description}</p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>

      <div
        className={`rounded-xl border border-slate-200/90 dark:border-[#3D333F] bg-white dark:bg-[#221E24] ${
          divided ? "divide-y divide-slate-100 dark:divide-[#322934]" : "p-5"
        }`}
      >
        {children}
      </div>
    </section>
  );
}

interface SettingsRowProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  badge?: ReactNode;
  control: ReactNode;
  htmlFor?: string;
}

export function SettingsRow({
  icon,
  title,
  description,
  badge,
  control,
  htmlFor,
}: SettingsRowProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4">
      <div className="flex items-start gap-3 min-w-0">
        {icon ? (
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 dark:border-[#3D333F] bg-slate-50 dark:bg-[#1A161C] text-slate-600 dark:text-[#BEB2BC]">
            {icon}
          </span>
        ) : null}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {htmlFor ? (
              <label
                htmlFor={htmlFor}
                className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3] cursor-pointer"
              >
                {title}
              </label>
            ) : (
              <span className="text-[13px] font-semibold text-slate-900 dark:text-[#F5F0F3]">
                {title}
              </span>
            )}
            {badge}
          </div>
          {description ? (
            <p className="text-xs text-slate-500 dark:text-[#A99CA5] mt-0.5 leading-relaxed">
              {description}
            </p>
          ) : null}
        </div>
      </div>

      <div className="shrink-0 self-end sm:self-center">{control}</div>
    </div>
  );
}

interface SettingsSwitchProps {
  id: string;
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}

export function SettingsSwitch({
  id,
  checked,
  disabled = false,
  label,
  onChange,
}: SettingsSwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BE4F74]/40 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#221E24] disabled:opacity-50 disabled:cursor-not-allowed ${
        checked
          ? "border-[#BE4F74] bg-[#BE4F74]"
          : "border-slate-300 dark:border-[#4B404E] bg-slate-200 dark:bg-[#2F2833]"
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
          checked ? "translate-x-[22px]" : "translate-x-[3px]"
        }`}
      />
    </button>
  );
}

interface SettingsBannerProps {
  tone: "success" | "error" | "info" | "warning";
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function SettingsBanner({
  tone,
  message,
  actionLabel,
  onAction,
}: SettingsBannerProps) {
  const styles = {
    success:
      "border-emerald-200 bg-emerald-50/90 text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200",
    error:
      "border-rose-200 bg-rose-50/90 text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200",
    warning:
      "border-amber-200 bg-amber-50/90 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200",
    info:
      "border-slate-200 bg-slate-50 text-slate-800 dark:border-[#3D333F] dark:bg-[#1D1820] dark:text-[#E5DCE1]",
  }[tone];

  const Icon =
    tone === "success" ? CheckCircle : tone === "info" ? Info : WarningCircle;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex flex-wrap items-center justify-between gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${styles}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Icon size={16} weight="fill" className="shrink-0" />
        <span>{message}</span>
      </div>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="rounded-md px-2.5 py-1 text-xs font-semibold underline-offset-2 hover:underline shrink-0"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

interface SettingsSaveBarProps {
  isDirty: boolean;
  isSaving: boolean;
  onDiscard: () => void;
  submitLabel?: string;
}

export function SettingsSaveBar({
  isDirty,
  isSaving,
  onDiscard,
  submitLabel = "Lưu thay đổi",
}: SettingsSaveBarProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-slate-100 dark:border-[#322934]">
      <p className="text-xs text-slate-500 dark:text-[#A99CA5]">
        {isDirty
          ? "Bạn có thay đổi chưa lưu."
          : "Tất cả thay đổi đã được đồng bộ."}
      </p>
      <div className="flex items-center gap-2.5 self-end sm:self-auto">
        <button
          type="button"
          disabled={!isDirty || isSaving}
          onClick={onDiscard}
          className={SETTINGS_SECONDARY_BTN_CLS}
        >
          Hủy thay đổi
        </button>
        <button
          type="submit"
          disabled={!isDirty || isSaving}
          className={SETTINGS_PRIMARY_BTN_CLS}
        >
          {isSaving ? "Đang lưu..." : submitLabel}
        </button>
      </div>
    </div>
  );
}
