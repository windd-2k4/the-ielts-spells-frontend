import type { Metadata } from "next";
import { StudentPasswordRecovery } from "@/features/student-auth/StudentPasswordRecovery";

export const metadata: Metadata = { title: "Đặt mật khẩu mới | The IELTS Spells" };

export default function ResetPasswordPage() {
  return <StudentPasswordRecovery mode="reset" />;
}
