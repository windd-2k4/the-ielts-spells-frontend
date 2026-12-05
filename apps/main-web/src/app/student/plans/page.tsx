import { Suspense } from "react";
import { StudentPlansPage } from "@/features/student-plans/StudentPlansPage";

export const metadata = { title: "Gói học tập | The IELTS Spells" };
export default function Page() {
  return <Suspense fallback={<p role="status">Đang tải gói học tập…</p>}><StudentPlansPage /></Suspense>;
}
