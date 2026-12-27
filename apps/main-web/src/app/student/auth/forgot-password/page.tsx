import type { Metadata } from "next";
import { StudentPasswordRecovery } from "@/features/student-auth/StudentPasswordRecovery";

export const metadata: Metadata = { title: "Quên mật khẩu | The IELTS Spells" };

export default function ForgotPasswordPage() {
  return <StudentPasswordRecovery mode="request" />;
}
