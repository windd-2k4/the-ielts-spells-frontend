"use client";

import { getPracticeAccessStatus, redeemPracticeAccessCode } from "./practiceApi";
import type { PracticeAccessStatus } from "@ielts/contracts";
import { ArrowRight, Key, SpinnerGap } from "@phosphor-icons/react";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import styles from "./PracticeAccessBoundary.module.css";

export function PracticeAccessBoundary({ children, skill }: { children: ReactNode; skill: "READING" | "LISTENING" }) {
  const [status, setStatus] = useState<PracticeAccessStatus | null>(null);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [redeeming, setRedeeming] = useState(false);
  const [error, setError] = useState("");

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      setStatus(await getPracticeAccessStatus());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không kiểm tra được quyền truy cập.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void refresh(); }, []);

  async function redeem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!code.trim()) return;
    setRedeeming(true);
    setError("");
    try {
      const next = await redeemPracticeAccessCode(code.trim());
      setStatus(next);
      setCode("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Mã không hợp lệ hoặc đã hết hạn.");
    } finally {
      setRedeeming(false);
    }
  }

  if (status?.hasAccess) return <>{children}</>;

  return <main className={styles.stage}>
    <div className={styles.preview} aria-hidden="true">
      <div className={styles.previewHeader}>
        <div><span className={styles.previewEyebrow}>THƯ VIỆN LUYỆN ĐỀ</span><h2>{skill === "READING" ? "Reading" : "Listening"}</h2></div>
        <div className={styles.previewTabs}><span /><span /><span /></div>
      </div>
      <div className={styles.previewToolbar}><span /><span /><span /></div>
      <div className={styles.previewGrid}>{Array.from({ length: 8 }, (_, index) => <div key={index} className={styles.previewCard}>
        <div className={styles.previewImage} /><div className={styles.previewLine} /><div className={styles.previewLineShort} /><div className={styles.previewPill} />
      </div>)}</div>
    </div>
    <div className={styles.veil} aria-hidden="true" />
    <section className={styles.card} aria-labelledby="practice-access-title">
      <div className={styles.cardSheen} aria-hidden="true" />
      <div className={styles.icon}><Key size={22} weight="duotone" /></div>
      <h1 id="practice-access-title">Nhập mã để mở khóa</h1>
      {loading ? <p className={styles.loading}><SpinnerGap size={17} className={styles.spinner} /> Đang kiểm tra quyền truy cập…</p> : <form onSubmit={(event) => { void redeem(event); }} className={styles.form}>
        <label htmlFor="practice-access-code">Mã truy cập</label>
        <input id="practice-access-code" value={code} onChange={(event) => setCode(event.target.value)} autoComplete="off" placeholder="LR-XXXX-XXXX-XXXX" />
        <button type="submit" disabled={redeeming || !code.trim()}>
          {redeeming ? <SpinnerGap size={18} className={styles.spinner} /> : <>Mở khóa <ArrowRight size={18} /></>}
        </button>
      </form>}
      {error && <div role="alert" className={styles.error}>{error}{!loading && status === null && <button type="button" onClick={() => { void refresh(); }}>Thử lại</button>}</div>}
    </section>
  </main>;
}
