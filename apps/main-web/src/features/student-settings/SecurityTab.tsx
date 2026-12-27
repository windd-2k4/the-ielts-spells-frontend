"use client";

import {
  Check,
  Desktop,
  Envelope,
  Eye,
  EyeSlash,
  Key,
  ShieldCheck,
  SignOut,
  X,
} from "@phosphor-icons/react";
import type { Session } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  SETTINGS_INPUT_CLS,
  SETTINGS_PRIMARY_BTN_CLS,
  SETTINGS_SECONDARY_BTN_CLS,
  SettingsBanner,
  SettingsRow,
  SettingsSection,
} from "./SettingsPrimitives";

function parseDeviceSummary() {
  if (typeof navigator === "undefined") return "Trình duyệt web";
  const ua = navigator.userAgent;
  const browser = ua.includes("Edg/")
    ? "Microsoft Edge"
    : ua.includes("Chrome/")
      ? "Google Chrome"
      : ua.includes("Firefox/")
        ? "Mozilla Firefox"
        : ua.includes("Safari/")
          ? "Safari"
          : "Trình duyệt";
  const os = ua.includes("Windows")
    ? "Windows"
    : ua.includes("Mac OS")
      ? "macOS"
      : ua.includes("Android")
        ? "Android"
        : ua.includes("iPhone") || ua.includes("iPad")
          ? "iOS"
          : ua.includes("Linux")
            ? "Linux"
            : "Thiết bị cá nhân";
  return `${browser} trên ${os}`;
}

function PasswordChangeDialog({
  open,
  userEmail,
  hasPasswordIdentity,
  onClose,
  onSuccess,
}: {
  open: boolean;
  userEmail: string | null;
  hasPasswordIdentity: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  const criteria = useMemo(
    () => ({
      length: newPassword.length >= 8,
      caseMix: /[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword),
      number: /[0-9]/.test(newPassword),
      special: /[^A-Za-z0-9]/.test(newPassword),
    }),
    [newPassword],
  );

  const strengthScore = useMemo(() => {
    if (!newPassword) return 0;
    return [criteria.length, criteria.caseMix, criteria.number, criteria.special].filter(Boolean).length;
  }, [criteria, newPassword]);

  if (!open) return null;

  const resetAndClose = () => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setErrorMsg(null);
    onClose();
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);

    if (hasPasswordIdentity && !currentPassword) {
      setErrorMsg("Vui lòng nhập mật khẩu hiện tại để xác thực.");
      return;
    }
    if (newPassword.length < 8) {
      setErrorMsg("Mật khẩu mới phải có ít nhất 8 ký tự.");
      return;
    }
    if (hasPasswordIdentity && currentPassword === newPassword) {
      setErrorMsg("Mật khẩu mới không được trùng với mật khẩu hiện tại.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg("Mật khẩu xác nhận không khớp.");
      return;
    }

    setSubmitting(true);
    try {
      if (hasPasswordIdentity && userEmail) {
        const { error: reauthError } = await supabase.auth.signInWithPassword({
          email: userEmail,
          password: currentPassword,
        });
        if (reauthError) {
          setErrorMsg("Mật khẩu hiện tại không chính xác.");
          setSubmitting(false);
          return;
        }
      }

      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setErrorMsg(error.message || "Không thể cập nhật mật khẩu.");
        return;
      }

      resetAndClose();
      onSuccess("Đã cập nhật mật khẩu tài khoản thành công.");
    } catch {
      setErrorMsg("Đã xảy ra sự cố kết nối khi đổi mật khẩu.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
      onClick={resetAndClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="password-dialog-title"
        className="w-full max-w-md rounded-xl border border-slate-200 dark:border-[#3D333F] bg-white dark:bg-[#221E24] p-6 shadow-xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="password-dialog-title" className="text-base font-bold text-slate-900 dark:text-[#F5F0F3]">
              Đổi mật khẩu
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#A99CA5] mt-0.5">
              {hasPasswordIdentity
                ? "Xác nhận mật khẩu hiện tại trước khi đặt mật khẩu mới."
                : "Thiết lập mật khẩu đăng nhập cho tài khoản của bạn."}
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Đóng hộp thoại đổi mật khẩu"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#2C2630] hover:text-slate-700"
          >
            <X size={16} />
          </button>
        </div>

        {errorMsg ? <SettingsBanner tone="error" message={errorMsg} /> : null}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {hasPasswordIdentity ? (
            <div>
              <label htmlFor="sec-current-password" className="block text-xs font-semibold text-slate-700 dark:text-[#BEB2BC] mb-1.5">
                Mật khẩu hiện tại
              </label>
              <div className="relative">
                <input
                  id="sec-current-password"
                  type={showCurrent ? "text" : "password"}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Nhập mật khẩu hiện tại"
                  className={`${SETTINGS_INPUT_CLS} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((prev) => !prev)}
                  aria-label={showCurrent ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showCurrent ? <EyeSlash size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          ) : null}

          <div>
            <label htmlFor="sec-new-password" className="block text-xs font-semibold text-slate-700 dark:text-[#BEB2BC] mb-1.5">
              Mật khẩu mới
            </label>
            <div className="relative">
              <input
                id="sec-new-password"
                type={showNew ? "text" : "password"}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Tối thiểu 8 ký tự"
                className={`${SETTINGS_INPUT_CLS} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowNew((prev) => !prev)}
                aria-label={showNew ? "Ẩn mật khẩu mới" : "Hiện mật khẩu mới"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showNew ? <EyeSlash size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {newPassword ? (
              <div className="mt-2 rounded-lg border border-slate-200/80 dark:border-[#3D333F] bg-slate-50 dark:bg-[#19151B] p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-slate-500">Độ mạnh mật khẩu</span>
                  <span
                    className={
                      strengthScore <= 1
                        ? "text-rose-600"
                        : strengthScore <= 3
                          ? "text-amber-600"
                          : "text-emerald-600"
                    }
                  >
                    {strengthScore <= 1 ? "Yếu" : strengthScore <= 3 ? "Trung bình" : "Mạnh"}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1 h-1">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={`rounded-sm ${
                        strengthScore >= step
                          ? strengthScore <= 1
                            ? "bg-rose-500"
                            : strengthScore <= 3
                              ? "bg-amber-500"
                              : "bg-emerald-500"
                          : "bg-slate-200 dark:bg-slate-700"
                      }`}
                    />
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-500 dark:text-[#A99CA5]">
                  <span className={criteria.length ? "text-emerald-600 font-medium" : ""}>• Tối thiểu 8 ký tự</span>
                  <span className={criteria.caseMix ? "text-emerald-600 font-medium" : ""}>• Chữ hoa &amp; thường</span>
                  <span className={criteria.number ? "text-emerald-600 font-medium" : ""}>• Có chữ số</span>
                  <span className={criteria.special ? "text-emerald-600 font-medium" : ""}>• Ký tự đặc biệt</span>
                </div>
              </div>
            ) : null}
          </div>

          <div>
            <label htmlFor="sec-confirm-password" className="block text-xs font-semibold text-slate-700 dark:text-[#BEB2BC] mb-1.5">
              Xác nhận mật khẩu mới
            </label>
            <div className="relative">
              <input
                id="sec-confirm-password"
                type={showConfirm ? "text" : "password"}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                className={`${SETTINGS_INPUT_CLS} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={showConfirm ? "Ẩn mật khẩu xác nhận" : "Hiện mật khẩu xác nhận"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showConfirm ? <EyeSlash size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-[#322934]">
            <button type="button" onClick={resetAndClose} className={SETTINGS_SECONDARY_BTN_CLS}>
              Hủy
            </button>
            <button type="submit" disabled={submitting} className={SETTINGS_PRIMARY_BTN_CLS}>
              {submitting ? "Đang cập nhật..." : "Cập nhật mật khẩu"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface SecurityTabProps {
  session: Session | null;
  profileEmail?: string | null;
  onSignOut: () => Promise<void>;
}

export function SecurityTab({ session, profileEmail, onSignOut }: SecurityTabProps) {
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [confirmResetEmail, setConfirmResetEmail] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const [mfaState, setMfaState] = useState<{
    loading: boolean;
    verifiedCount: number;
    unavailableReason: string | null;
  }>({ loading: true, verifiedCount: 0, unavailableReason: null });

  const [deviceSummary, setDeviceSummary] = useState("Trình duyệt web");

  useEffect(() => {
    setDeviceSummary(parseDeviceSummary());
  }, []);

  useEffect(() => {
    let mounted = true;
    void supabase.auth.mfa
      .listFactors()
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) {
          setMfaState({ loading: false, verifiedCount: 0, unavailableReason: error.message });
          return;
        }
        const verified = [...(data?.totp ?? []), ...(data?.phone ?? [])].filter(
          (factor) => factor.status === "verified",
        );
        setMfaState({ loading: false, verifiedCount: verified.length, unavailableReason: null });
      })
      .catch(() => {
        if (mounted) {
          setMfaState({
            loading: false,
            verifiedCount: 0,
            unavailableReason: "Không truy vấn được cấu hình 2FA từ hệ thống xác thực.",
          });
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const userEmail = profileEmail || session?.user?.email || null;
  const hasPasswordIdentity = Boolean(
    session?.user?.identities?.some((identity) => identity.provider === "email")
    ?? (session?.user?.app_metadata?.provider === "email"),
  );
  const authProviderLabel =
    session?.user?.app_metadata?.provider === "google"
      ? "Google OAuth"
      : session?.user?.app_metadata?.provider === "facebook"
        ? "Facebook OAuth"
        : "Email & Mật khẩu";
  const lastSignInText = session?.user?.last_sign_in_at
    ? new Date(session.user.last_sign_in_at).toLocaleString("vi-VN")
    : "Không có dữ liệu thời gian";

  const handleSendResetEmail = async () => {
    if (!userEmail) {
      setNotice({ tone: "error", text: "Không tìm thấy địa chỉ email của tài khoản." });
      return;
    }
    setSendingReset(true);
    setNotice(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(userEmail, {
        redirectTo: typeof window !== "undefined" ? `${window.location.origin}/student/auth/reset-password?recovery=1` : undefined,
      });
      if (error) throw error;
      setConfirmResetEmail(false);
      setNotice({ tone: "success", text: `Đã gửi liên kết đặt lại mật khẩu tới ${userEmail}.` });
    } catch (error) {
      setNotice({
        tone: "error",
        text: error instanceof Error ? error.message : "Không thể gửi email khôi phục lúc này.",
      });
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div className="space-y-6">
      {notice ? <SettingsBanner tone={notice.tone} message={notice.text} /> : null}

      {/* Authentication & Password Center */}
      <SettingsSection
        title="Đăng nhập & Mật khẩu"
        description="Quản lý phương thức xác thực và mật khẩu truy cập tài khoản."
        divided
      >
        <SettingsRow
          icon={<Key size={16} weight="bold" />}
          title="Mật khẩu tài khoản"
          description={`Phương thức đăng nhập hiện tại: ${authProviderLabel}.`}
          control={
            <button
              type="button"
              onClick={() => setPasswordModalOpen(true)}
              className={SETTINGS_SECONDARY_BTN_CLS}
            >
              Đổi mật khẩu
            </button>
          }
        />

        <SettingsRow
          icon={<Envelope size={16} weight="bold" />}
          title="Gửi liên kết khôi phục mật khẩu"
          description={userEmail ? `Gửi email đặt lại mật khẩu về ${userEmail}.` : "Chưa có email đăng nhập."}
          control={
            confirmResetEmail ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={sendingReset}
                  onClick={() => setConfirmResetEmail(false)}
                  className={SETTINGS_SECONDARY_BTN_CLS}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={sendingReset}
                  onClick={() => void handleSendResetEmail()}
                  className={SETTINGS_PRIMARY_BTN_CLS}
                >
                  {sendingReset ? "Đang gửi..." : "Xác nhận gửi"}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!userEmail}
                onClick={() => setConfirmResetEmail(true)}
                className={SETTINGS_SECONDARY_BTN_CLS}
              >
                Gửi email khôi phục
              </button>
            )
          }
        />
      </SettingsSection>

      {/* Two-Factor Authentication */}
      <SettingsSection
        title="Xác thực hai yếu tố (2FA)"
        description="Trạng thái yếu tố xác thực được đồng bộ trực tiếp từ hệ thống đăng nhập."
        divided
      >
        <SettingsRow
          icon={<ShieldCheck size={16} weight="bold" />}
          title="Trạng thái 2FA (TOTP / Điện thoại)"
          description={
            mfaState.loading
              ? "Đang kiểm tra trạng thái xác thực..."
              : mfaState.unavailableReason
                ? mfaState.unavailableReason
                : mfaState.verifiedCount > 0
                  ? `Đã kích hoạt ${mfaState.verifiedCount} yếu tố xác thực bổ sung cho tài khoản.`
                  : "Tài khoản chưa kích hoạt xác thực 2 bước (2FA). Hiện tại luồng tự bật TOTP chưa mở trên cổng học viên."
          }
          badge={
            mfaState.loading ? (
              <span className="rounded-md bg-slate-100 dark:bg-[#2C2630] px-2 py-0.5 text-[11px] font-medium text-slate-500">
                Đang kiểm tra
              </span>
            ) : mfaState.verifiedCount > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/40 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <Check size={11} weight="bold" />
                Đang bật
              </span>
            ) : (
              <span className="rounded-md border border-slate-200 dark:border-[#3D333F] bg-slate-50 dark:bg-[#1A161C] px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-[#BEB2BC]">
                Chưa bật
              </span>
            )
          }
          control={null}
        />
      </SettingsSection>

      {/* Active Session */}
      <SettingsSection
        title="Phiên đăng nhập hiện tại"
        description="Thông tin phiên trình duyệt đang hoạt động. Hệ thống chưa hỗ trợ liệt kê và thu hồi từ xa các thiết bị khác."
        divided
      >
        <SettingsRow
          icon={<Desktop size={16} weight="bold" />}
          title={deviceSummary}
          description={`Đăng nhập gần nhất: ${lastSignInText}${userEmail ? ` · ${userEmail}` : ""}`}
          badge={
            <span className="rounded-md border border-emerald-200 bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/40 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              Phiên hiện tại
            </span>
          }
          control={
            confirmSignOut ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmSignOut(false)}
                  className={SETTINGS_SECONDARY_BTN_CLS}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 px-3.5 text-xs font-semibold text-white transition-colors"
                >
                  <SignOut size={14} weight="bold" />
                  <span>Xác nhận đăng xuất</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSignOut(true)}
                className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900/70 bg-white dark:bg-[#221E24] hover:bg-rose-50 dark:hover:bg-rose-950/30 px-3.5 text-xs font-semibold text-rose-700 dark:text-rose-300 transition-colors"
              >
                <SignOut size={14} />
                <span>Đăng xuất</span>
              </button>
            )
          }
        />
      </SettingsSection>

      <PasswordChangeDialog
        open={passwordModalOpen}
        userEmail={userEmail}
        hasPasswordIdentity={hasPasswordIdentity}
        onClose={() => setPasswordModalOpen(false)}
        onSuccess={(message) => setNotice({ tone: "success", text: message })}
      />
    </div>
  );
}
