"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowSquareOut, ChatCircle, GearSix, X } from "@phosphor-icons/react";
import { useStudentSession } from "@/features/student-auth/StudentSessionProvider";
import { isFloatingTutorHidden } from "./floatingTutorVisibility";
import styles from "./FloatingTutor.module.css";

const TutorWorkspace = dynamic(() => import("./TutorWorkspace").then(module => module.TutorWorkspace), {
  ssr: false,
  loading: () => <p className={styles.loading} role="status">Đang mở cuộc trò chuyện…</p>,
});

export function FloatingTutor() {
  const pathname = usePathname();
  const { session, isLoading } = useStudentSession();
  if (isFloatingTutorHidden(pathname)) return null;

  // Switching accounts must discard the previous owner's draft and conversation.
  return <FloatingTutorWidget key={session?.user.id ?? "guest"} signedIn={!!session} sessionLoading={isLoading} />;
}

function FloatingTutorWidget({ signedIn, sessionLoading }: { signedIn: boolean; sessionLoading: boolean }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [conversation, setConversation] = useState<string | null>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const workspaceHref = conversation ? `/student/ai-tutor?conversation=${encodeURIComponent(conversation)}` : "/student/ai-tutor";

  useEffect(() => { if (open) panel.current?.focus(); }, [open]);

  function minimize() {
    setOpen(false);
    requestAnimationFrame(() => launcher.current?.focus());
  }

  return <div className={styles.widget} data-floating-spellie>
    <button ref={launcher} className={styles.launcher} hidden={open} aria-label="Mở chat với Spellie"
      aria-haspopup="dialog" aria-expanded={open} aria-controls={mounted ? "floating-spellie-chat" : undefined}
      onClick={() => { setMounted(true); setOpen(true); }}>
      <span className={styles.launcherLabel}><ChatCircle size={18} weight="duotone" />Hỏi Spellie</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/spellie-v2/spellie_owl_greeting.webp" width={60} height={60} alt="" />
    </button>
    {mounted && <section ref={panel} id="floating-spellie-chat" className={styles.panel} hidden={!open}
      role="dialog" aria-modal="false" aria-labelledby="floating-spellie-title" tabIndex={-1}
      onKeyDown={event => { if (event.key === "Escape" && !event.defaultPrevented) { event.preventDefault(); minimize(); } }}>
      <header className={styles.header}>
        <div className={styles.identity}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/spellie-v2/spellie_owl_greeting.webp" width={42} height={42} alt="" />
          <div><h2 id="floating-spellie-title">Spellie AI Tutor</h2><p>Cùng bạn học IELTS mỗi ngày</p></div>
        </div>
        <div className={styles.actions}>
          {signedIn && <Link href="/student/settings/ai-connections" onClick={minimize} aria-label="Cài đặt kết nối AI" title="Cài đặt"><GearSix size={19} /></Link>}
          <Link href={workspaceHref} onClick={minimize} aria-label="Mở trang chat đầy đủ" title="Mở rộng"><ArrowSquareOut size={19} /></Link>
          <button onClick={minimize} aria-label="Thu nhỏ chat Spellie" title="Thu nhỏ"><X size={20} /></button>
        </div>
      </header>
      <div className={styles.body}>
        {sessionLoading ? <p className={styles.loading} role="status">Đang kiểm tra phiên đăng nhập…</p>
          : signedIn ? <TutorWorkspace embedded compact conversationId={conversation} onConversation={setConversation} />
          : <div className={styles.signIn}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/spellie-v2/spellie_owl_greeting.webp" width={100} height={100} alt="Spellie chào bạn" />
            <h3>Bạn muốn học gì hôm nay?</h3>
            <p>Đăng nhập để trò chuyện với Spellie, hỏi về IELTS và lưu lại các cuộc trò chuyện của bạn.</p>
            <Link href="/student/login?next=%2Fstudent%2Fai-tutor" onClick={minimize}>Đăng nhập để trò chuyện</Link>
          </div>}
      </div>
    </section>}
  </div>;
}
