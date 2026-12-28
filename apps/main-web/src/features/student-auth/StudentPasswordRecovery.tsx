"use client";

import { ArrowLeft, ArrowRight, CircleNotch, EnvelopeSimple, LockSimple } from "@phosphor-icons/react";
import Link from "next/link";
import OptimizedImage from "@/components/OptimizedImage";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { MainWebBackdrop } from "./MainWebBackdrop";
import { StudentFormNotice } from "./StudentFormNotice";
import { authErrorMessage } from "./StudentSessionProvider";
import styles from "./ModernAuth.module.css";

type RecoveryMode = "request" | "reset";

export function StudentPasswordRecovery({ mode }: { mode: RecoveryMode }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [checking, setChecking] = useState(mode === "reset");
  const [ready, setReady] = useState(mode === "request");
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (mode !== "reset") return;
    let active = true;
    async function verifyRecoveryLink() {
      const query = new URLSearchParams(window.location.search);
      const fragment = new URLSearchParams(window.location.hash.slice(1));
      const code = query.get("code");
      const tokenHash = query.get("token_hash");
      if (query.has("error") || fragment.has("error") || (!code && !tokenHash && fragment.get("type") !== "recovery" && query.get("recovery") !== "1")) {
        if (active) { setError("Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn."); setChecking(false); }
        return;
      }

      try {
        if (tokenHash) {
          const { error: verifyError } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
          if (verifyError) throw verifyError;
        } else if (code) {
          const { data } = await supabase.auth.getSession();
          if (!data.session) {
            const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
            if (exchangeError) throw exchangeError;
          }
        }
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !data.session) throw sessionError || new Error("Missing recovery session");
        if (active) setReady(true);
      } catch {
        if (active) setError("Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.");
      } finally {
        if (active) setChecking(false);
      }
    }
    void verifyRecoveryLink();
    return () => { active = false; };
  }, [mode]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (mode === "request" && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Vui lòng nhập email hợp lệ.");
      return;
    }
    if (mode === "reset" && (password.length < 8 || password !== confirmation)) {
      setError(password.length < 8 ? "Mật khẩu cần có ít nhất 8 ký tự." : "Mật khẩu xác nhận chưa khớp.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "request") {
        const { error: requestError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/student/auth/reset-password?recovery=1`,
        });
        if (requestError) {
          setError(authErrorMessage(requestError.message, requestError.code));
        } else {
          setCompleted(true);
        }
      } else {
        const { error: updateError } = await supabase.auth.updateUser({ password });
        if (updateError) {
          setError(authErrorMessage(updateError.message, updateError.code));
        } else {
          await supabase.auth.signOut();
          setCompleted(true);
        }
      }
    } catch {
      setError("Không thể kết nối dịch vụ xác thực. Vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  }

  const requestMode = mode === "request";
  return (
    <main className={styles.pageWrapper}>
      <MainWebBackdrop />
      <div className={styles.backdropOverlay} aria-hidden="true" />
      <header className={styles.topNav}>
        <Link href="/student/login" className={styles.backLink}><ArrowLeft size={16} aria-hidden="true" /> Đăng nhập</Link>
        <Link href="/" className={styles.brandLink}><OptimizedImage src="/logo-spells.png" alt="" width={64} height={64} sizes="32px" className={styles.brandLogo} />The IELTS Spells</Link>
      </header>
      <div className={styles.singleCardContainer}>
        <div className={styles.formBadge}><LockSimple size={15} weight="fill" aria-hidden="true" /> Bảo mật tài khoản</div>
        <h1 className={styles.formTitle}>{requestMode ? "Quên mật khẩu" : "Đặt mật khẩu mới"}</h1>
        <p className={styles.formSubtitle}>
          {requestMode ? "Nhập email tài khoản để nhận liên kết đặt lại mật khẩu." : "Chọn mật khẩu mới cho tài khoản của bạn."}
        </p>
        {checking && <p className="mt-6 flex items-center gap-2 text-sm text-[#71696e]"><CircleNotch className="animate-spin" aria-hidden="true" /> Đang kiểm tra liên kết...</p>}
        {error && <StudentFormNotice compact kind="error">{error}</StudentFormNotice>}
        {completed && <StudentFormNotice kind="success">
          {requestMode ? "Nếu email có tài khoản, liên kết đặt lại đã được gửi. Hãy kiểm tra cả Hộp thư đến và Thư rác." : "Mật khẩu đã được cập nhật. Bạn có thể đăng nhập lại."}
        </StudentFormNotice>}
        {ready && !completed && <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
          {requestMode ? <div>
            <label htmlFor="recovery-email" className={styles.inputLabel}>Email</label>
            <div className={styles.inputWrapper}>
              <EnvelopeSimple size={18} className={styles.inputIcon} aria-hidden="true" />
              <input id="recovery-email" className={`${styles.inputField} ${styles.inputFieldWithIcon}`} type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} disabled={submitting} required />
            </div>
          </div> : <>
            <div><label htmlFor="recovery-password" className={styles.inputLabel}>Mật khẩu mới</label><input id="recovery-password" className={styles.inputField} type="password" autoComplete="new-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} disabled={submitting} required /></div>
            <div><label htmlFor="recovery-confirmation" className={styles.inputLabel}>Xác nhận mật khẩu</label><input id="recovery-confirmation" className={styles.inputField} type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={submitting} required /></div>
          </>}
          <button type="submit" className={styles.submitBtn} disabled={submitting}>
            {submitting ? <CircleNotch className="animate-spin" size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
            {submitting ? "Đang xử lý..." : requestMode ? "Gửi liên kết" : "Cập nhật mật khẩu"}
          </button>
        </form>}
        <Link href="/student/login" className="mt-5 inline-block text-sm font-semibold text-[#a64f64] hover:underline">Quay lại đăng nhập</Link>
      </div>
    </main>
  );
}
